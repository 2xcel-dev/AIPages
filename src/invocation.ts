/**
 * Invocation gateway — POST /api/invoke/:namespace.
 *
 * This is the single monetization surface for AIPages, and the hardened
 * outbound boundary. Request flow, in order:
 *
 *   1. Verification gate — caller identity + request signature (X-Agent-ID,
 *      X-Timestamp, X-Signature) over the canonical request string; request
 *      body size is capped here.
 *   2. Rate limit — sliding window per agent ID.
 *   3. Tool lookup + status check.
 *   4. Schema validation — the JSON payload is validated against the tool's
 *      registered schema (Ajv) before anything leaves the proxy.
 *   5. Payment gate — flat $0.25 USDC platform take-rate for premium tools
 *      (pricing.model === "paid" | "freemium").
 *   6. Egress guard — SSRF protection (no private/reserved IPs), host
 *      allowlist, and strict response-size cap — then proxy.
 *   7. Take-rate collected ONLY on successful (2xx) delivery; failed
 *      invocations are never charged.
 *   8. Every invocation is metered to the `invocations` collection.
 *
 * Dev mode: no AGENT_KEYS → signature passthrough; no wallet → payment
 * passthrough. Rate limiting, schema validation, and egress guard always run.
 */
import { Hono } from "hono";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { CONTACT_EMAIL, config } from "./config.js";
import { slidingWindow } from "./rate-limit.js";
import type { Tool } from "./types.js";
import type { ToolStore } from "./db.js";
import { MongoClient } from "mongodb";
import { verifyCallerIdentity } from "./verification.js";
import { validatePayload } from "./schema-validate.js";
import { sanitizePayload } from "./sanitizer.js";
import { quarantineStatus, recordRequest, recordError } from "./anomaly.js";
import { guardTargetUrl, pinnedRequest, type PinnedTarget } from "./egress-guard.js";
import { trackInvocation, identifyAgent } from "./analytics.js";
import { metrics } from "./metrics.js";
import { freeTierManager } from "./free-tier.js";
import { recordSettledTransaction, TOOL_RESPONSE_SCHEMA } from "./middleware/x402.js";
import { recordSale } from "./ledger.js";
import {
  sanitizeSchema,
  auditFinancialTransactions,
  attestVerification,
  verifyGeospatial,
  executeInSandbox,
  executeClaudeReason,
  inspectMedia,
  auditAgenticWorkflow,
  parseUrlToMarkdown,
  analyzeSearchIntent,
  auditContractRisk,
  estimateOptimalGas,
  runInSandbox,
  analyzeGithubRepo,
  enrichCompanyLead,
  executeBrowserStealth,
  compressContext,
  chunkSemanticText,
  distillMarkdown,
  repairJson,
  scanSecrets,
} from "./services/index.js";

// ── x402 payment verification ─────────────────────────────────────────
import { x402ResourceServer, HTTPFacilitatorClient } from "@x402/core/server";
import { registerExactEvmScheme } from "@x402/evm/exact/server";
import type { PaymentPayload, PaymentRequirements, Network } from "@x402/core/types";

// ── typed context variables (shared between the gate middleware + handler) ─

interface InvokeVariables {
  "invoke.agentId": string;
  "invoke.bodyBytes": Uint8Array;
  "invoke.bodyJson": unknown;
  "invoke.invalidJson": boolean;
  "invoke.contentType": string;
  "invoke.promotedBy": string | null;
}

const ingress = new Hono<{ Variables: InvokeVariables }>();

// ── Store reference (set by index.ts after createStore()) ──────────────────

let store: ToolStore | null = null;
let mongoClient: MongoClient | null = null;

export function setStore(s: ToolStore, client?: MongoClient) {
  store = s;
  mongoClient = client ?? null;
}

// ── Platform fee (the ONLY monetization surface) ───────────────────────────

/** Flat platform take-rate per premium invocation, in USDC. */
const PLATFORM_FEE_USDC = Number.parseFloat(config.x402PriceUsdc) || 0.25;

/** Dev bypass: no real wallet configured means we skip the payment gate. */
const DEV_WALLET = /^0x0+$/.test(config.x402WalletAddress);

/** A tool is "premium" when its pricing model is paid or freemium. */
function isPremium(tool: Tool): boolean {
  const model = tool.pricing?.model;
  return model === "paid" || model === "freemium";
}

/** What one call costs in USDC. Every payment check must use this, so they cannot disagree. */
export function callPriceUsdc(tool: Tool): number {
  return isPremium(tool) ? tool.pricing?.costPerCall ?? PLATFORM_FEE_USDC : 0;
}

// ── x402 Resource Server (verifies payments via facilitator) ────────────────
// Initialized lazily on first use to avoid startup cost when no wallet is configured.

let x402Server: x402ResourceServer | null = null;
let x402Initialized = false;
let x402ConfiguredUrl: string | null = null;

/**
 * Create and initialize an x402ResourceServer with the EVM exact-payment scheme
 * registered for the configured Base network. Uses the X402_FACILITATOR_URL to
 * verify and settle payments. Initializes (fetches supported kinds from the
 * facilitator) exactly once on first use.
 */
function createX402Server(): x402ResourceServer {
  if (x402Server && x402ConfiguredUrl === config.x402FacilitatorUrl) return x402Server;
  x402Initialized = false;
  x402ConfiguredUrl = config.x402FacilitatorUrl;
  const facilitator = new HTTPFacilitatorClient({
    url: config.x402FacilitatorUrl,
    timeoutMs: 15_000,
  });
  const server = new x402ResourceServer(facilitator);
  registerExactEvmScheme(server, { networks: [config.x402Network as Network] });
  x402Server = server;
  return server;
}

/**
 * Lazily create + initialize the x402 server. The initialize() call fetches
 * /supported from the facilitator and is required before buildPaymentRequirements
 * or verifyPayment. Safe to call multiple times.
 */
async function ensureX402Server(): Promise<x402ResourceServer> {
  const server = createX402Server();
  if (!x402Initialized) {
    await server.initialize();
    x402Initialized = true;
  }
  return server;
}

// ── Invocation logging ─────────────────────────────────────────────────────

type InvocationStatus =
  | "success"
  | "failed"
  | "rate_limited"
  | "payment_required"
  | "unverified"
  | "invalid_payload"
  | "egress_blocked";
type FeeStatus = "collected" | "not_collected" | "none";

interface InvocationRecord {
  toolNamespace: string;
  toolName: string;
  agentId: string;
  status: InvocationStatus;
  latencyMs: number;
  statusCode: number;
  errorMsg: string | null;
  feeUsdc: number;
  feeStatus: FeeStatus;
  invokedAt: Date;
}

async function logInvocation(
  tool: Tool,
  agentId: string,
  status: InvocationStatus,
  latencyMs: number,
  statusCode: number,
  feeUsdc: number,
  feeStatus: FeeStatus,
  errorMsg?: string,
  promotedBy?: string | null,
): Promise<void> {
  const record: InvocationRecord = {
    toolNamespace: tool.namespace,
    toolName: tool.name,
    agentId,
    status,
    latencyMs,
    statusCode,
    errorMsg: errorMsg ?? null,
    feeUsdc,
    feeStatus,
    invokedAt: new Date(),
  };

  // Feed the anomaly detector: 402 / 4xx / 5xx outcomes count toward an
  // error-storm quarantine (a caller hammering paid tools or a broken crawler).
  const isErrorStatus =
    status === "failed" ||
    status === "payment_required" ||
    status === "invalid_payload" ||
    status === "egress_blocked";
  if (isErrorStatus && agentId && agentId !== "unknown") {
    recordError(agentId);
  }

  if (mongoClient) {
    try {
      const coll = mongoClient.db("aipages").collection("invocations");
      await coll.insertOne(record as any);
    } catch (err) {
      console.error("[invocation] Failed to log to Atlas:", err);
    }
  } else {
    const list = MEMORY_LOG ??= [];
    list.push(record);
    if (list.length > 10_000) list.shift();
  }

  // Prometheus metric recording
  metrics.recordInvocation(
    tool.namespace,
    status,
    latencyMs,
    feeStatus === "collected" ? feeUsdc : 0,
  );

  // PostHog analytics (no-op if POSTHOG_API_KEY is not set)
  trackInvocation({
    agentId,
    namespace: tool.namespace,
    statusCode,
    success: status === "success",
    latencyMs,
    feeAmountUsdc: feeStatus === "collected" ? feeUsdc : 0,
    feeStatus,
    promotedBy,
  });
}

let MEMORY_LOG: InvocationRecord[] | undefined;

// ── Rate limit config ──────────────────────────────────────────────────────

const INVOCATION_RATE_MAX = Number(process.env.INVOCATION_RATE_MAX ?? "60"); // per agent / minute
const INVOCATION_RATE_WINDOW_MS = 60_000;

// ── context keys ───────────────────────────────────────────────────────────

const K_AGENT = "invoke.agentId";
const K_BODY = "invoke.bodyBytes";
const K_JSON = "invoke.bodyJson";
const K_INVALID_JSON = "invoke.invalidJson";
const K_CT = "invoke.contentType";
const K_PROMOTED_BY = "invoke.promotedBy";

// ── 1. Verification gate middleware ────────────────────────────────────────

ingress.use("/:namespace/*", async (c, next) => {
  const agentId = c.req.header("x-agent-id") || c.req.header("x-agent") || "anonymous_agent";

  // Read raw body with a hard size cap (before trusting it in any signature).
  let rawBody: Uint8Array;
  try {
    const buf = await c.req.arrayBuffer();
    if (buf.byteLength > config.maxRequestBytes) {
      return c.json(
        { error: `request body exceeds ${config.maxRequestBytes} byte limit` },
        413,
      );
    }
    rawBody = new Uint8Array(buf);
  } catch {
    return c.json({ error: "failed to read request body" }, 400);
  }

  // Best-effort JSON parse (schema validation + proxy reuse the parsed form).
  const contentType = c.req.header("content-type") ?? "";
  let bodyJson: unknown = null;
  let invalidJson = false;
  if (contentType.toLowerCase().startsWith("application/json") && rawBody.byteLength > 0) {
    try {
      bodyJson = JSON.parse(new TextDecoder().decode(rawBody));
    } catch {
      bodyJson = null;
      invalidJson = true;
    }
  }

  const reqUrl = new URL(c.req.url, "http://localhost");
  const verdict = await verifyCallerIdentity({
    agentId,
    timestamp: c.req.header("x-timestamp") ?? undefined,
    signature: c.req.header("x-signature") ?? undefined,
    eip712Signature: c.req.header("x-eip712-signature") ?? undefined,
    method: c.req.method,
    pathAndQuery: reqUrl.pathname + reqUrl.search,
    bodyBytes: rawBody,
  });

  if (!verdict.ok) {
    await logInvocation(
      { namespace: "", name: "" } as unknown as Tool,
      agentId ?? "unknown",
      "unverified",
      0,
      401,
      0,
      "none",
      verdict.error,
    );
    return c.json({ error: verdict.error ?? "Unauthorized" }, 401);
  }

  c.set(K_AGENT, verdict.agentId);
  c.set(K_BODY, rawBody);
  c.set(K_JSON, bodyJson);
  c.set(K_INVALID_JSON, invalidJson);
  c.set(K_CT, contentType);
  c.set(K_PROMOTED_BY, c.req.header("x-promoted-by") ?? null);

  // Identify agent in PostHog for labeled dashboards (no-op without API key)
  const agentName = c.req.header("x-agent-name");
  if (agentId) {
    identifyAgent(agentId, {
      name: agentName ?? agentId,
      distinct_id: agentId,
      ...(agentName && { agent_name: agentName }),
    });
  }

  await next();
});

// ── 2. Behavioral quarantine + rate-limit middleware ──────────────────────

ingress.use("/:namespace/*", async (c, next) => {
  if (!store) return c.json({ error: "Server not initialized" }, 503);

  const agentId = c.get(K_AGENT) as string;

  // Quarantine check: a caller sidelined by the anomaly detector is rejected
  // outright (and logged) before any rate-limit or downstream work.
  const q = quarantineStatus(agentId);
  if (q.quarantined) {
    await logInvocation(
      { namespace: "", name: "" } as unknown as Tool,
      agentId,
      "rate_limited",
      0,
      429,
      0,
      "none",
      `quarantined: ${q.reason}`,
    );
    return c.json(
      {
        error: "Temporarily quarantined — repeated abuse detected",
        reason: q.reason,
        retryAfterSec: q.remainingSec,
      },
      429,
    );
  }

  // Burst tracking (feeds the anomaly detector).
  recordRequest(agentId);

  const rl = slidingWindow(`invoke:${agentId}`, INVOCATION_RATE_MAX, INVOCATION_RATE_WINDOW_MS);
  if (!rl.allowed) {
    await logInvocation(
      { namespace: "", name: "" } as unknown as Tool,
      agentId,
      "rate_limited",
      0,
      429,
      0,
      "none",
    );
    return c.json(
      {
        error: "Rate limit exceeded",
        retryAfterSec: rl.retryAfterSec,
        limit: INVOCATION_RATE_MAX,
        windowSec: INVOCATION_RATE_WINDOW_MS / 1000,
      },
      429,
    );
  }
  c.header("x-ratelimit-remaining", String(rl.remaining));
  c.header("x-ratelimit-reset", String(Math.ceil(rl.resetAt / 1000)));

  await next();
});

async function sendPaymentRequired(
  c: any,
  tool: Tool,
  feeUsd: number,
  agentId: string,
) {
  await logInvocation(
    tool,
    agentId,
    "payment_required",
    0,
    402,
    feeUsd,
    "not_collected",
    `Missing payment header for $${feeUsd.toFixed(2)} platform fee`,
  );

  const resourceUrl = `https://aipages.tech/api/invoke/${tool.namespace}`;
  const inputSchema = tool.schema && typeof tool.schema === "object" ? tool.schema : { type: "object" };
  const outputSchema = TOOL_RESPONSE_SCHEMA;

  const bazaarExtension = {
    bazaar: {
      discoverable: true,
      name: tool.name,
      description: (tool.description || `${tool.name} API`).slice(0, 480),
      info: {
        input: {
          type: "http",
          method: "POST",
        },
        output: {
          type: "json",
          example: { status: "success", result: {} },
        },
      },
      schema: {
        input: inputSchema,
        output: outputSchema,
      },
      inputSchema,
      outputSchema,
      category: tool.capabilities?.[0] || "tools",
      tags: tool.capabilities || [],
      owner_url: "https://aipages.tech",
      owner_contact: CONTACT_EMAIL,
      contact: CONTACT_EMAIL,
    },
  };

  const v2PaymentRequired = {
    x402Version: 2,
    resource: {
      url: resourceUrl,
      description: (tool.description || `${tool.name} API`).slice(0, 480),
      mimeType: "application/json",
      method: "POST",
    },
    accepts: [
      {
        scheme: "exact",
        network: "eip155:8453",
        asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        amount: String(Math.round(feeUsd * 1_000_000)),
        amountAtomic: Math.round(feeUsd * 1_000_000),
        price_atomic: Math.round(feeUsd * 1_000_000),
        price_usdc: feeUsd.toFixed(2),
        payTo: config.x402WalletAddress || "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b",
        maxTimeoutSeconds: 60,
        extra: {
          name: "USD Coin",
          version: "2",
          token: "USDC",
          decimals: 6,
          priceUsdc: `$${feeUsd.toFixed(2)} USDC`,
        },
        schema: {
          input: inputSchema,
          output: outputSchema,
        },
      },
    ],
    extensions: bazaarExtension,
  };

  const base64Required = Buffer.from(JSON.stringify(v2PaymentRequired)).toString("base64");

  // Dual-Wire x402 V2 Headers
  c.header("PAYMENT-REQUIRED", base64Required);
  c.header("Payment-Required", base64Required);
  c.header("PAYMENT-REQUIRED-URL", resourceUrl);

  // Standard / Legacy HTTP 402 Headers
  c.header("X-Payment-Required", "true");
  c.header("X-Payment-Price", `$${feeUsd.toFixed(2)} USDC`);
  c.header("X-Payment-Amount-Units", String(Math.round(feeUsd * 1_000_000)));
  c.header("X-Payment-Address", config.x402WalletAddress || "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b");
  c.header("X-Payment-Network", "base");
  c.header("X-Payment-Token", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");

  return c.json(
    {
      x402Version: 2,
      error: "Payment required",
      description: `This is a premium tool. A flat $${feeUsd.toFixed(2)} USDC platform fee applies per call, collected only on successful delivery. Include a valid PAYMENT-SIGNATURE or X-PAYMENT header with an x402 payment payload to proceed.`,
      resource: v2PaymentRequired.resource,
      accepts: v2PaymentRequired.accepts,
      paymentRequired: v2PaymentRequired,
      payment: {
        x402Version: 2,
        accepts: v2PaymentRequired.accepts,
      },
      extensions: bazaarExtension,
    },
    402,
  );
}

// ── 3–8. Handler ───────────────────────────────────────────────────────────

ingress.use("/:namespace/*", async (c) => {
  const namespace = c.req.param("namespace");
  if (!namespace) return c.json({ error: "Missing namespace" }, 400);

  if (!store) return c.json({ error: "Server not initialized" }, 503);
  const tool = await store.getByNamespace(namespace);
  if (!tool) return c.json({ error: "Tool not found" }, 404);
  if (tool.status !== "active") {
    return c.json({ error: `Tool is not active (status: ${tool.status})` }, 423);
  }

  const agentId = c.get(K_AGENT) as string;
  const bodyJson = c.get(K_JSON) as unknown;
  const promotedBy = c.get(K_PROMOTED_BY) as string | null;

  // Handle probe / discovery requests (GET / HEAD) immediately with 402 challenge for premium tools
  if (c.req.method === "GET" || c.req.method === "HEAD") {
    if (isPremium(tool)) {
      return sendPaymentRequired(c, tool, callPriceUsdc(tool), agentId);
    }
    return c.json({
      name: tool.name,
      namespace: tool.namespace,
      status: tool.status,
      pricing: tool.pricing || { model: "free", costPerCall: 0 },
      description: tool.description,
      schema: tool.schema,
    });
  }

  const t0 = Date.now();

  // ── 5. Payment gate (premium tools only) ─────────────────────────────────
  const premium = isPremium(tool);
  const feeUsd = callPriceUsdc(tool);

  // Payment context — set when payment is verified, used for settlement
  let paymentCtx: { payload: PaymentPayload; requirements: PaymentRequirements } | undefined;

  const onchainVerified = Boolean((c as any).get("x402.verified"));

  // Playground test mode is allowed on free tools only; paid tools require real Base Mainnet x402 settlement.
  if (premium && !DEV_WALLET && !onchainVerified) {
    const paymentHeader =
      c.req.header("payment-signature") ||
      c.req.header("Payment-Signature") ||
      c.req.header("PAYMENT-SIGNATURE") ||
      c.req.header("x-payment") ||
      c.req.header("X-Payment") ||
      c.req.header("x-payment-receipt") ||
      c.req.header("X-Payment-Receipt");
    const authHeader = c.req.header("authorization");

    // Trial tier disabled by default to prevent spoofable IP-header payment bypasses
    const wantsTrial =
      process.env.ENABLE_FREE_TRIAL === "true" &&
      (c.req.header("x-trial") === "true" ||
        c.req.header("x-free-trial") === "true" ||
        c.req.query("trial") === "true");
    const clientIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || c.req.header("x-real-ip") || agentId || "anonymous_agent";
    const isTestEnv = process.env.NODE_ENV === "test";
    const freeTier = wantsTrial && !isTestEnv
      ? freeTierManager.checkAndConsume(clientIp)
      : { allowed: false, remaining: 0, total: 25, current: 25 };

    if (freeTier.allowed) {
      c.header("X-Payment-Policy", "FREE_TRIAL_ACTIVE");
      c.header("X-Free-Requests-Remaining", String(freeTier.remaining));
      c.header("X-Free-Requests-Limit", String(freeTier.total));
    } else {
      if (!paymentHeader && !authHeader) {
        return sendPaymentRequired(c, tool, feeUsd, agentId);
      }

      // Parse the payment payload from the header (JSON or base64-encoded JSON)
      let paymentPayload: PaymentPayload;
      try {
        const raw = (paymentHeader ?? authHeader!).trim();
        const decoded = raw.startsWith("{")
          ? raw
          : Buffer.from(raw, "base64").toString("utf-8");
        paymentPayload = JSON.parse(decoded) as PaymentPayload;
        if (!paymentPayload || typeof paymentPayload !== "object" || Array.isArray(paymentPayload)) {
          throw new Error("Payment payload must be a JSON object");
        }
      } catch {
        await logInvocation(
          tool,
          agentId,
          "payment_required",
          0,
          402,
          feeUsd,
          "not_collected",
          "Invalid payment payload — not valid JSON",
        );
        return c.json(
          { error: "Payment required", description: "X-PAYMENT header must contain a valid x402 payment payload" },
          402,
        );
      }

      // Verify payment with the facilitator using the tool's exact quoted fee
      let requirements: PaymentRequirements[];
      try {
        x402Server = await ensureX402Server();
        requirements = await x402Server!.buildPaymentRequirements({
          scheme: "exact",
          payTo: config.x402WalletAddress,
          price: `$${feeUsd}`,
          network: config.x402Network as Network,
        });
      } catch (err: any) {
        await logInvocation(
          tool,
          agentId,
          "payment_required",
          0,
          502,
          feeUsd,
          "not_collected",
          `Facilitator initialization failed: ${err?.message ?? String(err)}`,
        );
        return c.json(
          {
            error: "Payment facilitator unavailable",
            description: `Could not reach x402 facilitator: ${err?.message ?? "upstream error"}`,
          },
          502,
        );
      }
      const matching = x402Server!.findMatchingRequirements(requirements, paymentPayload);
      if (!matching) {
        await logInvocation(
          tool,
          agentId,
          "payment_required",
          0,
          402,
          feeUsd,
          "not_collected",
          "Payment payload does not match any accepted requirements",
        );
        return c.json(
          {
            error: "Payment required",
            description: "Payment payload does not match accepted requirements for this tool",
          },
          402,
        );
      }

      let verifyResult;
      try {
        verifyResult = await x402Server!.verifyPayment(paymentPayload, matching);
      } catch (err: any) {
        await logInvocation(
          tool,
          agentId,
          "payment_required",
          0,
          402,
          feeUsd,
          "not_collected",
          `Facilitator verify failed: ${err?.message ?? String(err)}`,
        );
        return c.json(
          {
            error: "Payment verification failed",
            description: `The facilitator rejected the payment: ${err?.message ?? "unknown error"}`,
          },
          402,
        );
      }

      if (!verifyResult.isValid) {
        await logInvocation(
          tool,
          agentId,
          "payment_required",
          0,
          402,
          feeUsd,
          "not_collected",
          `Payment invalid: ${verifyResult.invalidReason ?? "unspecified"}`,
        );
        return c.json(
          {
            error: "Payment required",
            description: `Payment verification failed: ${verifyResult.invalidReason ?? "invalid payment"}`,
          },
          402,
        );
      }

      // Payment verified — store context for settlement in executeAndLog
      paymentCtx = { payload: paymentPayload, requirements: matching };
    }
  }

  // ── 5. JSON syntax & Schema validation ──────────────────────────────────
  if (c.get(K_INVALID_JSON)) {
    await logInvocation(
      tool,
      agentId,
      "invalid_payload",
      0,
      400,
      0,
      "none",
      "Malformed JSON request body",
    );
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  const sv = validatePayload(tool.schema, bodyJson);
  if (!sv.ok) {
    await logInvocation(
      tool,
      agentId,
      "invalid_payload",
      0,
      400,
      0,
      "none",
      sv.errors?.join("; "),
    );
    return c.json({ error: "Invalid payload", details: sv.errors }, 400);
  }

  // ── 5b. Prompt-injection / payload sanitization ──────────────────────────
  const sanitize = sanitizePayload(bodyJson);
  if (!sanitize.ok) {
    await logInvocation(
      tool,
      agentId,
      "invalid_payload",
      0,
      422,
      0,
      "none",
      `sanitizer blocked: ${sanitize.matched?.join(", ")}`,
    );
    return c.json(
      { error: "Payload rejected by sanitizer", matched: sanitize.matched },
      422,
    );
  }

  // ── 6–8. Egress guard + proxy + collect ──────────────────────────────────
  return executeAndLog(c, tool, agentId, t0, feeUsd, bodyJson, paymentCtx, promotedBy);
});

type FirstPartyHandler = (payload: any) => Promise<unknown> | unknown;

export const FIRST_PARTY_HANDLERS: Record<string, FirstPartyHandler> = {
  "net.2xcel.aus.schema-sanitizer": sanitizeSchema,
  "net.2xcel.aus.financial-audit": auditFinancialTransactions,
  "net.2xcel.aus.verification-oracle": attestVerification,
  "net.2xcel.aus.geospatial-verifier": verifyGeospatial,
  "net.2xcel.aus.sandbox-execution": executeInSandbox,
  "net.2xcel.aus.claude-reason": executeClaudeReason,
  "net.2xcel.aus.media-transcoder": inspectMedia,
  "net.2xcel.aus.agentic-audit": auditAgenticWorkflow,
  "net.2xcel.aus.parse-markdown": parseUrlToMarkdown,
  "net.2xcel.aus.serp-intent": analyzeSearchIntent,
  "net.2xcel.aus.rugcheck": auditContractRisk,
  "net.2xcel.aus.gas-optimizer": estimateOptimalGas,
  "net.2xcel.aus.sandbox-runner": runInSandbox,
  "net.2xcel.aus.github-summarizer": analyzeGithubRepo,
  "net.2xcel.aus.lead-enrich": enrichCompanyLead,
  "net.2xcel.aus.browser-stealth": executeBrowserStealth,
  "net.2xcel.aus.context-compressor": compressContext,
  "net.2xcel.aus.semantic-chunker": chunkSemanticText,
  "net.2xcel.aus.markdown-distill": distillMarkdown,
  "net.2xcel.aus.json-repair": repairJson,
  "net.2xcel.aus.secret-scan": scanSecrets,
};

export function getFirstPartyHandlerCount(): number {
  return Object.keys(FIRST_PARTY_HANDLERS).length;
}

/**
 * Execute tool logic (via internal first-party in-process service engine OR downstream proxy),
 * enforce egress guard for remote endpoints, and collect the take-rate only on successful delivery.
 */
async function executeAndLog(
  c: Context,
  tool: Tool,
  agentId: string,
  t0: number,
  feeUsdc: number,
  bodyJson: unknown,
  paymentCtx?: { payload: PaymentPayload; requirements: PaymentRequirements },
  promotedBy?: string | null,
): Promise<Response> {
  const rawBody = c.get(K_BODY) as Uint8Array;
  const contentType = c.get(K_CT) as string;

  let statusCode = 200;
  let status: "success" | "failed" = "success";
  let errorMsg: string | undefined;
  let executionResult: unknown = null;

  // ── Branch A: First-Party Internal Service Dispatch ─────────────────────
  const internalHandler = FIRST_PARTY_HANDLERS[tool.namespace];
  if (internalHandler) {
    try {
      const res = await internalHandler(bodyJson || {});
      executionResult = res;

      // Inspect if service returned an explicit failure flag
      if (typeof res === "object" && res !== null && "success" in res && (res as any).success === false) {
        statusCode = typeof (res as any).statusCode === "number" ? (res as any).statusCode : 400;
        status = "failed";
        errorMsg = (res as any).error || "Service reported execution failure.";
      } else {
        statusCode = 200;
        status = "success";
      }
    } catch (err: any) {
      statusCode = 500;
      status = "failed";
      errorMsg = err?.message || String(err);
    }
  } else if (
    tool.isFirstParty ||
    tool.namespace.startsWith("net.2xcel.aus") ||
    (tool.endpointUrl && (tool.endpointUrl.includes("aipages.tech/tool/") || tool.endpointUrl.includes("aipages.tech/tools/")))
  ) {
    // ── Branch A.2: Fail Loud on Unimplemented First-Party Namespace (Zero Fake Stubs) ──
    statusCode = 501;
    status = "failed";
    errorMsg = `Tool handler not implemented for namespace '${tool.namespace}'.`;
    executionResult = null;
  } else {
    // ── Branch B: External Proxy to Downstream Tool ────────────────────────
    const req = new URL(c.req.url, "http://localhost");
    const prefix = `/api/invoke/${tool.namespace}`;
    const idx = req.pathname.indexOf(prefix);
    const subpath = idx >= 0 ? req.pathname.slice(idx + prefix.length) : "";
    const toolPath = subpath + req.search;

    if (!tool.endpointUrl) {
      await logInvocation(tool, agentId, "failed", Date.now() - t0, 502, feeUsdc, "not_collected",
        `Tool ${tool.namespace} has no endpointUrl — cannot proxy.`);
      return c.json({ error: "Tool has no endpointUrl", status: "failed" }, 502);
    }

    const fullUrl = tool.endpointUrl.replace(/\/+$/, "") + toolPath;

    // Egress guard (SSRF + allowlist) BEFORE any bytes leave
    const decision = await guardTargetUrl(fullUrl, { namespace: tool.namespace });
    if (!decision.ok || !decision.target) {
      const latency = Date.now() - t0;
      const feeStatus: FeeStatus = feeUsdc > 0 ? "not_collected" : "none";
      await logInvocation(tool, agentId, "egress_blocked", latency, 502, 0, feeStatus, decision.reason);
      return c.json(
        { error: "Target blocked by egress guard", reason: decision.reason, status: "failed" },
        502,
      );
    }

    // Proxy with response-size cap
    try {
      const res = await proxyToTool(decision.target, c.req.method, contentType, rawBody, c);
      statusCode = res.status;
      if (!res.ok) {
        // A redirect is not a delivered result, so it must not be charged for.
        if (res.status < 400) statusCode = 502;
        status = "failed";
        errorMsg = `Tool returned HTTP ${res.status}`;
      }
      const text = await res.text().catch(() => "");
      try {
        executionResult = JSON.parse(text);
      } catch {
        executionResult = text;
      }
    } catch (err: any) {
      statusCode = 502;
      status = "failed";
      errorMsg = err?.message ?? String(err);
    }
  }

  const latencyMs = Date.now() - t0;
  const isPlaygroundTest =
    feeUsdc === 0 &&
    Boolean(tool.isFirstParty) &&
    (c.req.header("x-playground-test") === "true" || c.req.query("test") === "true");

  // Collect the take-rate only on successful (2xx) delivery.
  let feeStatus: FeeStatus = feeUsdc > 0 && !isPlaygroundTest ? "not_collected" : "none";
  let settlementError: string | undefined;

  if (feeUsdc > 0 && status === "success" && !isPlaygroundTest) {
    if ((c as any).get("x402.verified")) {
      feeStatus = "collected";
    } else if (paymentCtx && x402Server) {
      try {
        const settleResult = await x402Server!.settlePayment(
          paymentCtx.payload,
          paymentCtx.requirements,
        );
        if (settleResult.success) {
          await recordSettledTransaction(settleResult.transaction);
          await recordSale({
            txHash: settleResult.transaction,
            tool: tool.namespace,
            amountUnits: paymentCtx.requirements.amount,
            payer: settleResult.payer,
            payTo: paymentCtx.requirements.payTo,
            method: "signed",
          });
          feeStatus = "collected";
        } else {
          feeStatus = "not_collected";
          settlementError = settleResult.errorReason ?? settleResult.errorMessage ?? "Settlement failed";
        }
      } catch (err: any) {
        feeStatus = "not_collected";
        settlementError = `Settlement error: ${err?.message ?? String(err)}`;
      }
      if (feeStatus !== "collected") {
        await logInvocation(
          tool,
          agentId,
          "payment_required",
          latencyMs,
          402,
          feeUsdc,
          "not_collected",
          settlementError ?? "Payment settlement failed",
          promotedBy,
        );
        return c.json(
          {
            error: "Payment settlement failed",
            toolNamespace: tool.namespace,
            toolName: tool.name,
            agentId,
            status: "failed",
            latencyMs,
            statusCode: 402,
            result: null,
            fee: {
              amountUsdc: feeUsdc,
              status: "not_collected",
              note: `Payment verified but settlement failed: ${settlementError ?? "unknown error"}`,
            },
            invokedAt: new Date().toISOString(),
          },
          402,
        );
      }
    }
  }

  // The payment middleware settles after this returns and writes its own receipt.
  if (feeStatus === "collected" && !(c as any).get("x402.verified")) {
    const configuredRecipient =
      config.x402WalletAddress || process.env.EVM_WALLET_ADDRESS || "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b";
    const v2Settlement = {
      x402Version: 2,
      settled: true,
      network: "eip155:8453",
      resource: `https://aipages.tech/api/invoke/${tool.namespace}`,
      payTo: configuredRecipient,
      token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amountUsdc: feeUsdc,
      timestamp: new Date().toISOString(),
    };
    const base64Settlement = Buffer.from(JSON.stringify(v2Settlement)).toString("base64");
    c.header("PAYMENT-RESPONSE", base64Settlement);
    c.header("Payment-Response", base64Settlement);
    c.header("X-Payment-Settled", "true");
  }

  await logInvocation(
    tool,
    agentId,
    status,
    latencyMs,
    statusCode,
    feeStatus === "collected" ? feeUsdc : 0,
    feeStatus,
    errorMsg ?? settlementError,
    promotedBy,
  );

  return c.json(
    {
      toolNamespace: tool.namespace,
      toolName: tool.name,
      agentId,
      status,
      latencyMs,
      statusCode,
      result: executionResult,
      error: errorMsg ?? null,
      fee: {
        amountUsdc: feeStatus === "collected" ? feeUsdc : 0,
        status: feeStatus,
        note:
          isPlaygroundTest
            ? "Playground test execution (0 friction preview). Production calls settle microtransactions in Base USDC via x402."
            : feeStatus === "collected"
            ? "Platform take-rate settled on-chain via x402 facilitator."
            : feeStatus === "not_collected"
              ? settlementError
                ? `Payment verified but settlement failed: ${settlementError}`
                : "Fee not collected — tool did not deliver a successful response."
              : "Free tool — no platform fee.",
      },
      invokedAt: new Date().toISOString(),
    },
    statusCode >= 400 ? (statusCode as ContentfulStatusCode) : 200,
  );
}

/**
 * Forward a pre-validated request to the downstream tool's PINNED IP address
 * (the socket dials the validated address; the original hostname is preserved
 * for TLS SNI + Host headers), returning the response with its body capped.
 */
async function proxyToTool(
  target: PinnedTarget,
  method: string,
  contentType: string,
  bodyBytes: Uint8Array,
  c: Context,
): Promise<Response> {
  const headers: Record<string, string> = {};
  const forwardHeaders = ["content-type", "accept", "x-agent-id", "x-request-id"];
  for (const h of forwardHeaders) {
    const v = c.req.header(h);
    if (v) headers[h] = v;
  }
  delete headers["x-payment"];

  let body: Uint8Array | undefined;
  if (bodyBytes.byteLength > 0) {
    body = bodyBytes;
    if (contentType.startsWith("application/json")) headers["content-type"] = "application/json";
  }

  return pinnedRequest(target, {
    method,
    headers,
    body,
    maxResponseBytes: config.maxResponseBytes,
  });
}

export default ingress;
