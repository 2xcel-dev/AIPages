/**
 * Live Production Smoke Test & Anti-Simulation Gate (npm run verify:live)
 *
 * Hits live https://aipages.tech (or AIPAGES_LIVE_URL) and external ground-truth
 * targets (example.com, Base Mainnet RPC), failing loudly if any endpoint
 * is unreachable, returns non-200, or emits canned/simulated responses.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

export interface AssertionOutcome {
  ok: boolean;
  reason?: string;
}

export interface LiveCheckResult {
  name: string;
  target: string;
  httpStatus: number | null;
  latencyMs: number;
  passed: boolean;
  reason: string;
  excerpt: string;
}

export interface LiveSmokeReport {
  baseUrl: string;
  passedCount: number;
  failedCount: number;
  totalCount: number;
  results: LiveCheckResult[];
}

export const CANNED_SIGNATURES: readonly string[] = [
  "Extracted Content from ",
  "DOM bloat, advertisements, and navigation chrome removed",
  "Stealth Headless Cloud Container",
  "Bypassed (Cloudflare/DataDome)",
  "High-density LLM-optimized Markdown extracted from target domain",
  "Alex Rivera",
  "Morgan Chen",
  "Scoped modifications across core interfaces",
  "Clean adherence to semantic commit conventions",
  "active maintenance state with healthy dependency structures",
  "[sandbox-runner]",
  "[claude-reason:opus-5]",
  "Analyzed problem with systematic chain-of-thought decomposition",
  "Simulated secure micro-VM",
  "Successfully executed Agent Utility Service engine [",
];

function unwrapGateway(payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== "object") return {};
  const record = payload as Record<string, unknown>;
  if ("toolNamespace" in record && record.result && typeof record.result === "object") {
    return record.result as Record<string, unknown>;
  }
  return record;
}

function serializePayload(payload: unknown): string {
  if (typeof payload === "string") return payload;
  try {
    return JSON.stringify(payload) ?? "";
  } catch {
    return String(payload);
  }
}

export function findCannedMarkers(payload: unknown): string[] {
  const haystack = serializePayload(payload).toLowerCase();
  const matches: string[] = [];
  for (const sig of CANNED_SIGNATURES) {
    if (haystack.includes(sig.toLowerCase())) {
      matches.push(sig);
    }
  }
  return matches;
}

export function assertRealExampleDotCom(payload: unknown): AssertionOutcome {
  const canned = findCannedMarkers(payload);
  if (canned.length > 0) {
    return { ok: false, reason: `Detected canned marker(s): ${canned.join(", ")}` };
  }

  const inner = unwrapGateway(payload);
  const text = serializePayload(inner);
  const hasTitle = text.includes("Example Domain");
  const hasRealBody =
    text.includes("This domain is for use in illustrative examples") ||
    text.includes("This domain is for use in documentation examples");

  if (!hasTitle || !hasRealBody) {
    return {
      ok: false,
      reason:
        'Response did not contain live example.com ground-truth text ("Example Domain" + "This domain is for use in illustrative/documentation examples").',
    };
  }

  return { ok: true };
}

export function assertLiveBaseGas(payload: unknown, liveBlockNumber: number): AssertionOutcome {
  const canned = findCannedMarkers(payload);
  if (canned.length > 0) {
    return { ok: false, reason: `Detected canned marker(s): ${canned.join(", ")}` };
  }

  const inner = unwrapGateway(payload);
  if (inner.currentBaseFeeGwei === 0.008 && inner.l1BlobFeeGwei === 0.001) {
    return {
      ok: false,
      reason: "Detected hardcoded gasOptimizer values (currentBaseFeeGwei=0.008, l1BlobFeeGwei=0.001).",
    };
  }

  const blockNum = typeof inner.blockNumber === "number" ? inner.blockNumber : Number.NaN;
  if (!Number.isFinite(blockNum) || blockNum <= 0) {
    return {
      ok: false,
      reason: "Missing live numeric blockNumber from Base RPC telemetry.",
    };
  }

  if (Math.abs(liveBlockNumber - blockNum) > 1000) {
    return {
      ok: false,
      reason: `Stale or fabricated blockNumber=${blockNum} (live Base block is ${liveBlockNumber}).`,
    };
  }

  return { ok: true };
}

export function assertLiveSandboxResult(payload: unknown, expectedOutput: string): AssertionOutcome {
  const canned = findCannedMarkers(payload);
  if (canned.length > 0) {
    return { ok: false, reason: `Detected canned marker(s): ${canned.join(", ")}` };
  }

  const inner = unwrapGateway(payload);
  if (inner.status && inner.status !== "success") {
    return { ok: false, reason: `Sandbox execution status=${String(inner.status)}` };
  }
  if (typeof inner.exitCode === "number" && inner.exitCode !== 0) {
    return { ok: false, reason: `Sandbox exitCode=${inner.exitCode}` };
  }

  const stdout = typeof inner.stdout === "string" ? inner.stdout : "";
  if (!stdout.includes(expectedOutput)) {
    return {
      ok: false,
      reason: `Expected stdout to include "${expectedOutput}", got ${JSON.stringify(stdout)}.`,
    };
  }

  return { ok: true };
}

export function assertLiveClaudeReason(payload: unknown, expectedSubstring: string): AssertionOutcome {
  const canned = findCannedMarkers(payload);
  if (canned.length > 0) {
    return { ok: false, reason: `Detected canned marker(s): ${canned.join(", ")}` };
  }

  const inner = unwrapGateway(payload);
  const text =
    typeof inner.result === "string"
      ? inner.result
      : typeof inner.output === "string"
        ? inner.output
        : serializePayload(inner);

  if (!text.includes(expectedSubstring)) {
    return {
      ok: false,
      reason: `Expected reasoning output to include "${expectedSubstring}", got ${JSON.stringify(text.slice(0, 120))}.`,
    };
  }

  return { ok: true };
}

export function assertLiveLeadEnrich(payload: unknown): AssertionOutcome {
  const canned = findCannedMarkers(payload);
  if (canned.length > 0) {
    return { ok: false, reason: `Detected canned marker(s): ${canned.join(", ")}` };
  }

  const inner = unwrapGateway(payload);
  if (inner.foundedYear === 2021) {
    return {
      ok: false,
      reason: "Detected hardcoded placeholder foundedYear=2021.",
    };
  }

  const name = typeof inner.name === "string" ? inner.name.trim() : "";
  const domain = typeof inner.domain === "string" ? inner.domain.trim() : "";
  if (!name || !domain) {
    return {
      ok: false,
      reason: "Lead enrichment response is missing domain or company name.",
    };
  }

  return { ok: true };
}

export function assertLiveGithubSummary(payload: unknown): AssertionOutcome {
  const canned = findCannedMarkers(payload);
  if (canned.length > 0) {
    return { ok: false, reason: `Detected canned marker(s): ${canned.join(", ")}` };
  }

  const inner = unwrapGateway(payload);
  const health =
    inner.codebaseHealth && typeof inner.codebaseHealth === "object"
      ? (inner.codebaseHealth as Record<string, unknown>)
      : null;

  if (health && health.maintenanceScore === 94 && health.activeContributors === 6) {
    return {
      ok: false,
      reason: "Detected hardcoded codebaseHealth metrics (maintenanceScore=94, activeContributors=6).",
    };
  }

  const summary = typeof inner.executiveSummary === "string" ? inner.executiveSummary.trim() : "";
  if (!summary) {
    return { ok: false, reason: "Missing executiveSummary in GitHub summary response." };
  }

  return { ok: true };
}

function makeExcerpt(raw: string): string {
  const collapsed = raw.replace(/\s+/g, " ").trim();
  return collapsed.length > 300 ? `${collapsed.slice(0, 297)}...` : collapsed;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
): Promise<{ status: number; text: string; json: unknown; latencyMs: number }> {
  const t0 = Date.now();
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  const latencyMs = Date.now() - t0;
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, text, json, latencyMs };
}

async function invokeTool(
  baseUrl: string,
  namespace: string,
  body: Record<string, unknown>,
): Promise<{ status: number; text: string; json: unknown; latencyMs: number }> {
  return fetchWithTimeout(`${baseUrl}/tool/${namespace}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-playground-test": "true",
      "x-agent-id": "verify-live-smoke",
    },
    body: JSON.stringify(body),
  });
}

async function runCheck(
  name: string,
  target: string,
  fn: () => Promise<{ status: number; text: string; json: unknown; latencyMs: number }>,
  validate: (res: { status: number; text: string; json: unknown }) => AssertionOutcome,
): Promise<LiveCheckResult> {
  const t0 = Date.now();
  try {
    const res = await fn();
    if (res.status < 200 || res.status >= 300) {
      return {
        name,
        target,
        httpStatus: res.status,
        latencyMs: res.latencyMs,
        passed: false,
        reason: `Expected HTTP 2xx, got ${res.status}`,
        excerpt: makeExcerpt(res.text),
      };
    }
    const outcome = validate(res);
    return {
      name,
      target,
      httpStatus: res.status,
      latencyMs: res.latencyMs,
      passed: outcome.ok,
      reason: outcome.ok ? "OK" : outcome.reason || "Validation failed",
      excerpt: makeExcerpt(res.text),
    };
  } catch (err: unknown) {
    return {
      name,
      target,
      httpStatus: null,
      latencyMs: Date.now() - t0,
      passed: false,
      reason: err instanceof Error ? err.message : String(err),
      excerpt: "",
    };
  }
}

export async function runLiveSmokeTests(
  rawBaseUrl = process.env.AIPAGES_LIVE_URL || "https://aipages.tech",
): Promise<LiveSmokeReport> {
  const baseUrl = rawBaseUrl.replace(/\/+$/, "");
  const results: LiveCheckResult[] = [];

  // 1-4: Core platform & discovery endpoints
  results.push(
    await runCheck(
      "Platform Health",
      `GET ${baseUrl}/health`,
      () => fetchWithTimeout(`${baseUrl}/health`),
      ({ json }) => {
        const obj = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
        if (obj.status !== "healthy") {
          return { ok: false, reason: `Expected status="healthy", got ${String(obj.status)}` };
        }
        if (typeof obj.toolsTotal !== "number" || obj.toolsTotal <= 0) {
          return { ok: false, reason: `Expected toolsTotal > 0, got ${String(obj.toolsTotal)}` };
        }
        return { ok: true };
      },
    ),
  );

  results.push(
    await runCheck(
      "LLMs Discovery Index",
      `GET ${baseUrl}/llms.txt`,
      () => fetchWithTimeout(`${baseUrl}/llms.txt`),
      ({ text }) =>
        text.includes("aipages.tech")
          ? { ok: true }
          : { ok: false, reason: 'Expected llms.txt to reference "aipages.tech"' },
    ),
  );

  results.push(
    await runCheck(
      "MCP Discovery Manifest",
      `GET ${baseUrl}/mcp.json`,
      () => fetchWithTimeout(`${baseUrl}/mcp.json`),
      ({ json }) =>
        json && typeof json === "object"
          ? { ok: true }
          : { ok: false, reason: "Expected valid JSON object from /mcp.json" },
    ),
  );

  results.push(
    await runCheck(
      "x402 Bazaar Manifest",
      `GET ${baseUrl}/.well-known/x402.json`,
      () => fetchWithTimeout(`${baseUrl}/.well-known/x402.json`),
      ({ json, text }) => {
        if (!json || typeof json !== "object") {
          return { ok: false, reason: "Expected valid JSON object from /.well-known/x402.json" };
        }
        if (text.length >= 100_000) {
          return {
            ok: false,
            reason: `/.well-known/x402.json is ${text.length} bytes (>= 100,000 byte limit).`,
          };
        }
        return { ok: true };
      },
    ),
  );

  results.push(
    await runCheck(
      "Official MCP server.json",
      `GET ${baseUrl}/server.json`,
      () => fetchWithTimeout(`${baseUrl}/server.json`),
      ({ json }) =>
        json && typeof json === "object"
          ? { ok: true }
          : { ok: false, reason: "Expected valid JSON object from /server.json" },
    ),
  );

  // 5: External ground truth — example.com
  results.push(
    await runCheck(
      "External Ground Truth (example.com)",
      "GET https://example.com",
      () => fetchWithTimeout("https://example.com"),
      ({ text }) => {
        if (!text.includes("Example Domain") || !text.includes("This domain is for use in")) {
          return { ok: false, reason: "Unexpected live response from https://example.com" };
        }
        return { ok: true };
      },
    ),
  );

  // 6: External ground truth — Base Mainnet JSON-RPC
  let liveBlockNumber = 0;
  const baseRpcUrl = process.env.BASE_RPC_URL || "https://mainnet.base.org";
  results.push(
    await runCheck(
      "External Ground Truth (Base Mainnet RPC)",
      `POST ${baseRpcUrl}`,
      async () => {
        const t0 = Date.now();
        const blockRes = await fetchWithTimeout(baseRpcUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
        });
        const gasRes = await fetchWithTimeout(baseRpcUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "eth_gasPrice", params: [] }),
        });
        const blockHex =
          blockRes.json && typeof blockRes.json === "object"
            ? (blockRes.json as Record<string, unknown>).result
            : null;
        const gasHex =
          gasRes.json && typeof gasRes.json === "object"
            ? (gasRes.json as Record<string, unknown>).result
            : null;
        const blockNumber = typeof blockHex === "string" ? Number.parseInt(blockHex, 16) : 0;
        const gasWei = typeof gasHex === "string" ? Number.parseInt(gasHex, 16) : 0;
        const combined = {
          blockNumber,
          gasPriceGwei: gasWei / 1e9,
          blockHex,
          gasHex,
        };
        return {
          status: blockRes.status === 200 ? gasRes.status : blockRes.status,
          text: JSON.stringify(combined),
          json: combined,
          latencyMs: Date.now() - t0,
        };
      },
      ({ json }) => {
        const obj = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
        const bn = typeof obj.blockNumber === "number" ? obj.blockNumber : 0;
        if (bn <= 20_000_000) {
          return { ok: false, reason: `Unexpected Base blockNumber=${bn}` };
        }
        liveBlockNumber = bn;
        return { ok: true };
      },
    ),
  );

  // 7: Deterministic real service control — schema-sanitizer
  results.push(
    await runCheck(
      "Tool: schema-sanitizer",
      `POST ${baseUrl}/tool/net.2xcel.aus.schema-sanitizer`,
      () =>
        invokeTool(baseUrl, "net.2xcel.aus.schema-sanitizer", {
          data: { raw: "<script>alert(1)</script>Hello" },
        }),
      ({ text }) => {
        if (text.includes("<script>")) {
          return { ok: false, reason: "<script> tag was not stripped by schema-sanitizer" };
        }
        if (!text.includes("Hello")) {
          return { ok: false, reason: 'Expected sanitized output to preserve "Hello"' };
        }
        return { ok: true };
      },
    ),
  );

  // 8-13: Anti-simulation probes against live free flagship tools & strict 402 payment gates
  results.push(
    await runCheck(
      "Tool: parse-markdown (live example.com extraction)",
      `POST ${baseUrl}/tool/net.2xcel.aus.parse-markdown`,
      () =>
        invokeTool(baseUrl, "net.2xcel.aus.parse-markdown", {
          url: "https://example.com",
        }),
      ({ json, text }) => assertRealExampleDotCom(json ?? text),
    ),
  );

  results.push(
    await runCheck(
      "Tool: gas-optimizer (live Base Mainnet RPC telemetry)",
      `POST ${baseUrl}/tool/net.2xcel.aus.gas-optimizer`,
      () =>
        invokeTool(baseUrl, "net.2xcel.aus.gas-optimizer", {
          urgency: "standard",
        }),
      ({ json }) => assertLiveBaseGas(json, liveBlockNumber),
    ),
  );

  results.push(
    await runCheck(
      "Tool: markdown-distill (live token cleaning)",
      `POST ${baseUrl}/tool/net.2xcel.aus.markdown-distill`,
      () =>
        invokeTool(baseUrl, "net.2xcel.aus.markdown-distill", {
          raw_markdown: "<!-- comment -->\nAccept All Cookies\n# Title\n\nReal content line.",
        }),
      ({ json }) => {
        const inner = unwrapGateway(json);
        const cleaned = typeof inner.cleaned_markdown === "string" ? inner.cleaned_markdown : "";
        if (!cleaned.includes("Real content line") || cleaned.includes("Accept All Cookies")) {
          return { ok: false, reason: `Unexpected markdown-distill output: ${JSON.stringify(cleaned)}` };
        }
        return { ok: true };
      },
    ),
  );

  for (const paidTool of [
    { slug: "net.2xcel.aus.browser-stealth", body: { url: "https://example.com", extractMode: "markdown" } },
    { slug: "net.2xcel.aus.rugcheck", body: { contractAddress: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" } },
  ]) {
    results.push(
      await (async (): Promise<LiveCheckResult> => {
        const target = `POST ${baseUrl}/tool/${paidTool.slug}`;
        const res = await invokeTool(baseUrl, paidTool.slug, paidTool.body);
        const bodyObj = (res.json && typeof res.json === "object" ? res.json : {}) as Record<string, any>;
        const extra = bodyObj?.accepts?.[0]?.extra;
        const hasEip3009Meta = extra?.name === "USD Coin" && extra?.version === "2";
        const passed = res.status === 402 && hasEip3009Meta;
        return {
          name: `Payment Gate: ${paidTool.slug} enforces 402 + Coinbase EIP-3009 metadata`,
          target,
          httpStatus: res.status,
          latencyMs: res.latencyMs,
          passed,
          reason:
            res.status !== 402
              ? `Expected HTTP 402, got ${res.status}`
              : !hasEip3009Meta
                ? `Missing Coinbase EIP-3009 accepts[0].extra fields (expected name='USD Coin', version='2')`
                : "OK (enforces HTTP 402 with Coinbase EIP-3009 metadata)",
          excerpt: makeExcerpt(res.text),
        };
      })(),
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;

  return {
    baseUrl,
    passedCount,
    failedCount,
    totalCount: results.length,
    results,
  };
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(fileURLToPath(import.meta.url)) === path.resolve(entry);
}

if (isMainModule()) {
  runLiveSmokeTests()
    .then((report) => {
      console.log(`=== AIPages Live Production Smoke Test (${report.baseUrl}) ===`);
      for (const r of report.results) {
        const badge = r.passed ? "PASS" : "FAIL";
        const statusStr = r.httpStatus === null ? "ERR" : String(r.httpStatus);
        console.log(`[${badge}] ${r.name} | ${r.target} | HTTP ${statusStr} | ${r.latencyMs}ms`);
        if (!r.passed) {
          console.log(`  Reason : ${r.reason}`);
        }
        if (r.excerpt) {
          console.log(`  Excerpt: ${r.excerpt}`);
        }
      }
      console.log(
        `\nSUMMARY -> PASS: ${report.passedCount} | FAIL: ${report.failedCount} | TOTAL: ${report.totalCount}`,
      );
      process.exit(report.failedCount > 0 ? 1 : 0);
    })
    .catch((err) => {
      console.error("Fatal verify:live error:", err);
      process.exit(1);
    });
}
