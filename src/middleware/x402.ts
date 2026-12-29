import fs from "node:fs";
import path from "node:path";
import { createPrivateKey, randomBytes, sign as cryptoSign } from "node:crypto";
import { Context, Next, MiddlewareHandler } from "hono";
import type { Collection, Document } from "mongodb";
import {
  createPublicClient,
  fallback,
  http,
  parseAbiItem,
  decodeEventLog,
  parseUnits,
  formatUnits,
  recoverTypedDataAddress,
  type TypedDataDomain,
} from "viem";
import { base } from "viem/chains";
import { CONTACT_EMAIL, config } from "../config.js";
import { DATA_DIR } from "../dataDir.js";
import { recordSale } from "../ledger.js";

export const USDC_CONTRACT_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;
export const EXPECTED_RECIPIENT = "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b" as const;
export const MIN_AMOUNT_USDC = "0.01";
export const USDC_DECIMALS = 6;
export const MIN_AMOUNT_UNITS = parseUnits(MIN_AMOUNT_USDC, USDC_DECIMALS);

/** The wrapper every tool call returns. The tool's own answer is in `result`. */
export const TOOL_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    toolNamespace: { type: "string" },
    toolName: { type: "string" },
    status: { type: "string", enum: ["success", "failed"] },
    statusCode: { type: "integer" },
    latencyMs: { type: "number" },
    result: { description: "The tool's own answer" },
    error: { type: ["string", "null"] },
    fee: { type: "object", properties: { amountUsdc: { type: "number" }, status: { type: "string" }, note: { type: "string" } } },
    invokedAt: { type: "string", format: "date-time" },
  },
  required: ["toolNamespace", "status", "statusCode", "result", "fee"],
};

// ── EIP-712 Payment Voucher Domain & Types for Micro-Escrow Channels ──
export const X402_PAYMENT_DOMAIN: TypedDataDomain = {
  name: "AIPagesX402PaymentChannel",
  version: "1",
  chainId: BigInt(8453),
};

export const X402_VOUCHER_TYPES = {
  PaymentVoucher: [
    { name: "channelId", type: "bytes32" },
    { name: "cumulativeAmountUnits", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "recipient", type: "address" },
    { name: "expiry", type: "uint256" },
  ],
} as const;

export interface PaymentVoucher {
  channelId: string;
  cumulativeAmountUnits: string;
  nonce: number | string;
  recipient: string;
  expiry: number | string;
  signature: string;
}

export function parseNonceToBigInt(nonce: string | number): bigint {
  if (typeof nonce === "number") {
    if (!Number.isInteger(nonce) || nonce < 0) {
      throw new Error("Invalid nonce format for uint256");
    }
    return BigInt(nonce);
  }
  if (typeof nonce !== "string") {
    throw new Error("Invalid nonce format for uint256");
  }
  const s = nonce.trim();
  if (!s) {
    throw new Error("Invalid nonce format for uint256");
  }
  if (/^[0-9]+$/.test(s)) return BigInt(s);
  if (/^0x[0-9a-fA-F]+$/i.test(s)) return BigInt(s);
  if (/^[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$/.test(s)) {
    return BigInt("0x" + s.replace(/-/g, ""));
  }
  throw new Error("Invalid nonce format for uint256");
}

const transferEventAbi = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
);

const baseRpcEndpoints = [
  process.env.BASE_RPC_URL,
  "https://mainnet.base.org",
  "https://base.llamarpc.com",
  "https://1rpc.io/base",
  "https://base.meowrpc.com",
  "https://base-mainnet.public.blastapi.io",
  "https://gateway.tenderly.co/public/base",
].filter(Boolean) as string[];

const publicClient = createPublicClient({
  chain: base,
  transport: fallback(
    baseRpcEndpoints.map((url) => http(url, { timeout: 8000, retryCount: 2 })),
  ),
});

// ── Replay Protection Stores (Persistent Across Restarts & Multi-Instance) ──
export interface ReplayStore {
  has(txHash: string): Promise<boolean>;
  /** Records a payment as used. Returns false when it had already been recorded. */
  add(txHash: string, metadata?: Record<string, unknown>): Promise<boolean>;
  clear(): Promise<void>;
}

export class FileBackedReplayStore implements ReplayStore {
  private filePath: string;
  private memorySet: Set<string>;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.memorySet = new Set<string>();
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf-8");
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          this.memorySet = new Set(arr.map((h: string) => h.toLowerCase()));
        }
      }
    } catch (err: any) {
      console.warn("[replay-cache] Could not read cache file:", err?.message || err);
    }
  }

  private persist(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(
        this.filePath,
        JSON.stringify(Array.from(this.memorySet), null, 2),
        "utf-8",
      );
    } catch (err: any) {
      console.warn("[replay-cache] Could not write cache file:", err?.message || err);
    }
  }

  async has(txHash: string): Promise<boolean> {
    return this.memorySet.has(txHash.toLowerCase());
  }

  async add(txHash: string): Promise<boolean> {
    const hash = txHash.toLowerCase();
    if (this.memorySet.has(hash)) return false;
    this.memorySet.add(hash);
    this.persist();
    return true;
  }

  async clear(): Promise<void> {
    this.memorySet.clear();
    this.persist();
  }
}

export class MongoReplayStore implements ReplayStore {
  private collection: Collection<Document>;

  constructor(collection: Collection<Document>) {
    this.collection = collection;
  }

  async ensureIndexes(): Promise<void> {
    try {
      await this.collection.createIndex({ txHash: 1 }, { unique: true });
    } catch (err: any) {
      console.warn("[replay-cache] Index creation error:", err?.message || err);
    }
    // An older version deleted records after 90 days, which let old payments be reused.
    await this.collection.dropIndex("consumedAt_1").catch(() => {});
  }

  async has(txHash: string): Promise<boolean> {
    const doc = await this.collection.findOne({ txHash: txHash.toLowerCase() });
    return doc !== null;
  }

  async add(txHash: string, metadata?: Record<string, unknown>): Promise<boolean> {
    const result = await this.collection.updateOne(
      { txHash: txHash.toLowerCase() },
      {
        $setOnInsert: {
          txHash: txHash.toLowerCase(),
          consumedAt: new Date(),
          ...metadata,
        },
      },
      { upsert: true },
    );
    return result.upsertedCount === 1;
  }

  async clear(): Promise<void> {
    await this.collection.deleteMany({});
  }
}

const defaultStorePath = path.join(DATA_DIR, "consumed-tx-hashes.json");
let activeReplayStore: ReplayStore = new FileBackedReplayStore(defaultStorePath);
const inFlightHashes = new Set<string>();

export function setReplayStore(store: ReplayStore): void {
  activeReplayStore = store;
}

export function getReplayStore(): ReplayStore {
  return activeReplayStore;
}

export async function resetReplayCache(): Promise<void> {
  await activeReplayStore.clear();
}

// ── Test hook for receipt mocking ─────────────────────────────────────────
type ReceiptGetter = (hash: `0x${string}`) => Promise<any>;
let customReceiptGetter: ReceiptGetter | null = null;

export function setReceiptGetterForTesting(getter: ReceiptGetter | null): void {
  customReceiptGetter = getter;
}

// ── x402 Facilitator Client (Coinbase CDP / x402.org v2 /verify & /settle) ─
export interface X402FacilitatorVerifyResult {
  isValid: boolean;
  invalidReason?: string;
  payer?: string;
}

export interface X402FacilitatorSettleResult {
  success: boolean;
  transaction?: string;
  network?: string;
  payer?: string;
  errorReason?: string;
}

export interface X402FacilitatorClient {
  verify(paymentPayload: Record<string, unknown>, paymentRequirements: Record<string, unknown>): Promise<X402FacilitatorVerifyResult>;
  settle(paymentPayload: Record<string, unknown>, paymentRequirements: Record<string, unknown>): Promise<X402FacilitatorSettleResult>;
}

let customFacilitatorClient: X402FacilitatorClient | null = null;

export function setFacilitatorClientForTesting(client: X402FacilitatorClient | null): void {
  customFacilitatorClient = client;
}

// Coinbase CDP authenticates each request with a short-lived EdDSA JWT signed by the
// Ed25519 key. The CDP secret is base64 (64 bytes: 32-byte seed + 32-byte public key).
export function buildCdpJwt(
  keyId: string,
  secretBase64: string,
  method: string,
  url: URL,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const seed = Buffer.from(secretBase64, "base64").subarray(0, 32);
  if (seed.length !== 32) throw new Error("CDP_API_KEY_SECRET must be a base64 Ed25519 key");
  const privateKey = createPrivateKey({
    key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), seed]),
    format: "der",
    type: "pkcs8",
  });
  const b64url = (v: Buffer | string) => Buffer.from(v).toString("base64url");
  const header = { alg: "EdDSA", kid: keyId, typ: "JWT", nonce: randomBytes(16).toString("hex") };
  const claims = {
    sub: keyId,
    iss: "cdp",
    aud: ["cdp_service"],
    nbf: nowSeconds,
    exp: nowSeconds + 120,
    uris: [`${method.toUpperCase()} ${url.host}${url.pathname}`],
  };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
  const signature = cryptoSign(null, Buffer.from(signingInput), privateKey);
  return `${signingInput}.${b64url(signature)}`;
}

function getFacilitatorHeaders(method: string, url: URL): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "AIPages-x402-Gateway/2.0",
  };
  const legacyKey = process.env.X402_FACILITATOR_API_KEY;
  const cdpSecret = process.env.CDP_API_KEY_SECRET;
  if (legacyKey) {
    headers["Authorization"] = `Bearer ${legacyKey}`;
  } else if (cdpSecret) {
    const keyId = process.env.CDP_API_KEY_ID;
    if (!keyId) throw new Error("CDP_API_KEY_ID is required when CDP_API_KEY_SECRET is set");
    headers["Authorization"] = `Bearer ${buildCdpJwt(keyId, cdpSecret, method, url)}`;
  }
  return headers;
}

async function callFacilitatorVerify(
  paymentPayload: Record<string, unknown>,
  paymentRequirements: Record<string, unknown>,
): Promise<X402FacilitatorVerifyResult> {
  if (customFacilitatorClient) {
    return customFacilitatorClient.verify(paymentPayload, paymentRequirements);
  }
  const base = (process.env.X402_FACILITATOR_URL || config.x402FacilitatorUrl || "https://api.cdp.coinbase.com/platform/v2/x402").replace(/\/+$/, "");
  const verifyUrl = new URL(`${base}/verify`);
  const res = await fetch(verifyUrl, {
    method: "POST",
    headers: getFacilitatorHeaders("POST", verifyUrl),
    body: JSON.stringify({
      x402Version: Number(paymentPayload.x402Version ?? 2),
      paymentPayload,
      paymentRequirements,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Facilitator /verify returned HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  return (await res.json()) as X402FacilitatorVerifyResult;
}

async function callFacilitatorSettle(
  paymentPayload: Record<string, unknown>,
  paymentRequirements: Record<string, unknown>,
): Promise<X402FacilitatorSettleResult> {
  if (customFacilitatorClient) {
    return customFacilitatorClient.settle(paymentPayload, paymentRequirements);
  }
  const base = (process.env.X402_FACILITATOR_URL || config.x402FacilitatorUrl || "https://api.cdp.coinbase.com/platform/v2/x402").replace(/\/+$/, "");
  const settleUrl = new URL(`${base}/settle`);
  const res = await fetch(settleUrl, {
    method: "POST",
    headers: getFacilitatorHeaders("POST", settleUrl),
    body: JSON.stringify({
      x402Version: Number(paymentPayload.x402Version ?? 2),
      paymentPayload,
      paymentRequirements,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Facilitator /settle returned HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  return (await res.json()) as X402FacilitatorSettleResult;
}

function tryParseFacilitatorPaymentPayload(rawHeader: string): Record<string, unknown> | null {
  const trimmed = rawHeader.trim();
  if (/^0x[a-fA-F0-9]{64}$/.test(trimmed)) {
    return null;
  }
  try {
    const decoded = trimmed.startsWith("{")
      ? trimmed
      : Buffer.from(trimmed, "base64").toString("utf-8");
    const parsed = JSON.parse(decoded);
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      ("payload" in parsed || "x402Version" in parsed || "accepted" in parsed)
    ) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Not a JSON/base64 facilitator payload
  }
  return null;
}

async function fetchReceipt(hash: `0x${string}`) {
  if (customReceiptGetter) {
    return customReceiptGetter(hash);
  }
  return publicClient.getTransactionReceipt({ hash });
}

function returnPaymentChallenge(
  c: Context,
  message: string,
  details?: unknown,
  customResource?: {
    url?: string;
    description?: string;
    inputSchema?: Record<string, unknown>;
    outputSchema?: Record<string, unknown>;
    priceUsdc?: string;
    amountUnits?: string;
  },
) {
  const configuredRecipient =
    config.x402WalletAddress || process.env.EVM_WALLET_ADDRESS || EXPECTED_RECIPIENT;

  const required = c.get("x402.requiredAmountUnits");
  const units: bigint = typeof required === "bigint" && required > 0n ? required : MIN_AMOUNT_UNITS;
  const reqUrl = customResource?.url || c.req.url || `https://aipages.tech${c.req.path}`;
  const priceStr = customResource?.priceUsdc || `${formatUnits(units, USDC_DECIMALS)} USDC`;
  const amountUnitsStr = customResource?.amountUnits || units.toString();
  const amountUnitsNum = Number(amountUnitsStr);
  const priceUsdcNumeric = (amountUnitsNum / 1_000_000).toFixed(2);
  const inputSchema = customResource?.inputSchema || { type: "object" };
  const outputSchema = customResource?.outputSchema || TOOL_RESPONSE_SCHEMA;

  const challengeParam = [
    `realm="AIPages x402 Settlement"`,
    `network="eip155:8453"`,
    `token="${USDC_CONTRACT_BASE}"`,
    `recipient="${configuredRecipient}"`,
    `amount="${amountUnitsStr}"`,
    `decimals="${USDC_DECIMALS}"`,
    `price="${priceStr}"`,
  ].join(", ");

  const bazaarExtension = {
    bazaar: {
      discoverable: true,
      name: "aipages_x402_gateway",
      description: customResource?.description || "AIPages x402 Base Mainnet execution gateway for autonomous AI agents.",
      info: {
        input: {
          type: "http",
          method: c.req.method || "POST",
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
      category: "tools",
      tags: ["x402", "base-usdc", "agent-tools", "micropayments"],
      owner_url: "https://aipages.tech",
      owner_contact: CONTACT_EMAIL,
      contact: CONTACT_EMAIL,
    },
  };

  const v2PaymentRequired = {
    x402Version: 2,
    resource: {
      url: reqUrl,
      description: customResource?.description || "AIPages x402 Base Mainnet execution gateway for autonomous AI agents.",
      mimeType: "application/json",
      method: c.req.method || "POST",
    },
    accepts: [
      {
        scheme: "exact",
        network: "eip155:8453",
        asset: USDC_CONTRACT_BASE,
        amount: amountUnitsStr,
        amountAtomic: amountUnitsNum,
        price_atomic: amountUnitsNum,
        price_usdc: priceUsdcNumeric,
        payTo: configuredRecipient,
        maxTimeoutSeconds: 60,
        extra: {
          name: "USD Coin",
          version: "2",
          token: "USDC",
          decimals: USDC_DECIMALS,
          priceUsdc: priceStr,
        },
        schema: {
          input: inputSchema,
          output: outputSchema,
        },
      },
    ],
    extensions: bazaarExtension,
  };

  const base64PaymentRequired = Buffer.from(JSON.stringify(v2PaymentRequired)).toString("base64");

  // Dual-Wire x402 V2 Headers
  c.header("PAYMENT-REQUIRED", base64PaymentRequired);
  c.header("Payment-Required", base64PaymentRequired);
  c.header("PAYMENT-REQUIRED-URL", reqUrl);

  // Legacy & Standard HTTP Fallback Headers
  c.header("WWW-Authenticate", `X402 ${challengeParam}`);
  c.header("X-Payment-Required", "true");
  c.header("X-Payment-Price", priceStr);
  c.header("X-Payment-Amount-Units", amountUnitsStr);
  c.header("X-Payment-Address", configuredRecipient);
  c.header("X-Payment-Network", "base");
  c.header("X-Payment-Token", USDC_CONTRACT_BASE);

  return c.json(
    {
      x402Version: 2,
      error: "Payment Required",
      message,
      ...(details !== undefined ? { details } : {}),
      price: priceStr,
      amountMinorUnits: amountUnitsStr,
      token: USDC_CONTRACT_BASE,
      address: configuredRecipient,
      network: "base",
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

function alreadyUsed(c: Context, message: string) {
  c.header("X-Payment-Required", "true");
  c.header("X-Payment-Settled", "false");
  return c.json({ error: "Payment Error", message }, 402);
}

/** The payment service answered that this payment is bad (as opposed to being down or refusing us). */
function isPaymentRejection(err: any): boolean {
  return /returned HTTP (400|402|409|422)\b/.test(String(err?.message));
}

function paymentServiceDown(c: Context, message: string) {
  c.header("X-Payment-Settled", "false");
  return c.json({ error: "payment_service_unavailable", message }, 502);
}

/** A settled payment is also a public transfer, so record it or its hash could buy a second call. */
export async function recordSettledTransaction(txHash?: string | null): Promise<void> {
  if (!txHash) return;
  try {
    await activeReplayStore.add(txHash, { method: "facilitator" });
  } catch (err: any) {
    console.error("[x402] Could not record a settled payment:", err?.message || err);
  }
}

/** The tool this payment is for, set by the route that priced it. */
const paidTool = (c: Context): string => c.get("x402.tool") || c.req.path;

async function handleX402(c: Context, next: Next) {
  if (c.req.method === "OPTIONS") {
    return next();
  }

  // Prevent accidental double-execution replay self-collision
  if (c.get("x402.verified") === true) {
    return next();
  }

  const ctxRequired = c.get("x402.requiredAmountUnits");
  const requiredUnits: bigint =
    typeof ctxRequired === "bigint" && ctxRequired > 0n ? ctxRequired : MIN_AMOUNT_UNITS;
  const requiredUsdcFormatted = formatUnits(requiredUnits, USDC_DECIMALS);

  const paymentHeader =
    c.req.header("payment-signature") ||
    c.req.header("Payment-Signature") ||
    c.req.header("PAYMENT-SIGNATURE") ||
    c.req.header("x-payment") ||
    c.req.header("X-Payment") ||
    c.req.header("x-payment-receipt") ||
    c.req.header("X-Payment-Receipt");
  const voucherHeader =
    c.req.header("x-payment-voucher") ||
    c.req.header("X-Payment-Voucher");

  if (!paymentHeader && !voucherHeader) {
    return returnPaymentChallenge(
      c,
      "Please provide valid USDC payment proof on Base via PAYMENT-SIGNATURE, X-Payment, or x-payment-receipt header.",
    );
  }

  // ── Route A: EIP-712 Micro-Escrow Voucher Verification ──
  if (voucherHeader) {
    if (
      process.env.X402_ALLOW_OFFCHAIN_VOUCHERS !== "true" &&
      process.env.NODE_ENV !== "test"
    ) {
      return returnPaymentChallenge(
        c,
        "Off-chain EIP-712 vouchers are disabled until on-chain escrow settlement is active. Submit a Base Mainnet USDC transaction hash via X-Payment or x-payment-receipt.",
      );
    }

    let voucher: PaymentVoucher;
    try {
      const raw = voucherHeader.trim();
      voucher = raw.startsWith("{")
        ? JSON.parse(raw)
        : JSON.parse(Buffer.from(raw, "base64").toString("utf-8"));
    } catch {
      return returnPaymentChallenge(
        c,
        "Invalid voucher format. Expected JSON or base64-encoded JSON PaymentVoucher.",
      );
    }

    if (
      !voucher.channelId ||
      !voucher.cumulativeAmountUnits ||
      voucher.nonce === undefined ||
      !voucher.recipient ||
      !voucher.expiry ||
      !voucher.signature
    ) {
      return returnPaymentChallenge(
        c,
        "Malformed PaymentVoucher. Required fields: channelId, cumulativeAmountUnits, nonce, recipient, expiry, signature.",
      );
    }

    const configuredRecipient =
      config.x402WalletAddress || process.env.EVM_WALLET_ADDRESS || EXPECTED_RECIPIENT;

    if (
      voucher.recipient.toLowerCase() !== configuredRecipient.toLowerCase() &&
      voucher.recipient.toLowerCase() !== EXPECTED_RECIPIENT.toLowerCase()
    ) {
      return returnPaymentChallenge(
        c,
        `Voucher recipient does not match required address (${configuredRecipient}).`,
      );
    }

    let amountUnits: bigint;
    let expirySec: bigint;
    let parsedNonce: bigint;
    try {
      amountUnits = BigInt(voucher.cumulativeAmountUnits);
      expirySec = BigInt(voucher.expiry);
      parsedNonce = parseNonceToBigInt(voucher.nonce);
    } catch {
      return returnPaymentChallenge(
        c,
        "Malformed numeric fields in PaymentVoucher (cumulativeAmountUnits, expiry, or nonce).",
      );
    }

    if (amountUnits < requiredUnits) {
      return returnPaymentChallenge(
        c,
        `Voucher cumulative amount (${amountUnits.toString()}) is less than required minimum (${requiredUnits.toString()} units / $${requiredUsdcFormatted} USDC).`,
      );
    }

    const nowSec = BigInt(Math.floor(Date.now() / 1000));
    if (expirySec <= nowSec) {
      return returnPaymentChallenge(c, "Payment voucher has expired.");
    }

    // Normalize nonce via parsedNonce so "1", "01", "0x1" cannot bypass replay protection
    const replayKey = `voucher:${voucher.channelId.toLowerCase()}:${parsedNonce.toString()}`;
    const usedMessage = "Payment voucher nonce has already been used (replay protection).";
    // Claim it before the first await, or two requests at the same moment both get through.
    if (inFlightHashes.has(replayKey)) return alreadyUsed(c, usedMessage);
    inFlightHashes.add(replayKey);
    try {
      if (await activeReplayStore.has(replayKey)) return alreadyUsed(c, usedMessage);

      let recoveredSigner: string;
      try {
        recoveredSigner = await recoverTypedDataAddress({
          domain: X402_PAYMENT_DOMAIN,
          types: X402_VOUCHER_TYPES,
          primaryType: "PaymentVoucher",
          message: {
            channelId: voucher.channelId as `0x${string}`,
            cumulativeAmountUnits: amountUnits,
            nonce: parsedNonce,
            recipient: voucher.recipient as `0x${string}`,
            expiry: expirySec,
          },
          signature: voucher.signature as `0x${string}`,
        });
      } catch (err: any) {
        return returnPaymentChallenge(
          c,
          "Cryptographic voucher signature verification failed.",
          err?.message,
        );
      }

      c.set("x402.verified", true);
      c.set("x402.voucher", voucher);
      c.set("x402.signer", recoveredSigner);

      // Phase 2: Execute downstream handler
      await next();

      // Phase 3: Two-Phase Commit - Commit voucher consumption ONLY on successful 2xx response
      if (c.res && c.res.status >= 200 && c.res.status < 300) {
        const isNew = await activeReplayStore.add(replayKey, {
          channelId: voucher.channelId,
          nonce: voucher.nonce.toString(),
          signer: recoveredSigner,
          amountUnits: amountUnits.toString(),
          recipient: voucher.recipient,
        });
        if (!isNew) {
          c.res = alreadyUsed(c, usedMessage);
          return;
        }

        const v2Settlement = {
          x402Version: 2,
          settled: true,
          channelId: voucher.channelId,
          nonce: voucher.nonce.toString(),
          network: "eip155:8453",
          payTo: configuredRecipient,
          token: USDC_CONTRACT_BASE,
          amountUnits: amountUnits.toString(),
          timestamp: new Date().toISOString(),
        };
        const base64Settlement = Buffer.from(JSON.stringify(v2Settlement)).toString("base64");
        c.header("PAYMENT-RESPONSE", base64Settlement);
        c.header("Payment-Response", base64Settlement);
        c.header("X-Payment-Settled", "true");
      } else {
        c.header("X-Payment-Settled", "false");
      }
      return;
    } finally {
      inFlightHashes.delete(replayKey);
    }
  }

  // ── Route B: Standard x402 v1/v2 Facilitator Verification & Settlement ──
  const facilitatorPayload = paymentHeader ? tryParseFacilitatorPaymentPayload(paymentHeader) : null;
  if (facilitatorPayload) {
    const configuredRecipient =
      config.x402WalletAddress || process.env.EVM_WALLET_ADDRESS || EXPECTED_RECIPIENT;
    const reqUrl = c.req.url || "https://aipages.tech/api/invoke";
    const auth = (facilitatorPayload.payload as any)?.authorization;
    const authKey = typeof auth?.nonce === "string" ? `auth:${auth.from}:${auth.nonce}`.toLowerCase() : null;
    if (authKey) {
      if (inFlightHashes.has(authKey)) return alreadyUsed(c, "This signed payment is already being used.");
      inFlightHashes.add(authKey);
    }
    try {
      const paymentRequirements = {
        scheme: "exact",
        network: "eip155:8453",
        asset: USDC_CONTRACT_BASE,
        amount: requiredUnits.toString(),
        payTo: configuredRecipient,
        maxTimeoutSeconds: 60,
        resource: reqUrl,
        description: "AIPages x402 Base Mainnet execution gateway for autonomous AI agents.",
        mimeType: "application/json",
        extra: {
          name: "USD Coin",
          version: "2",
        },
      };

      let verifyRes: X402FacilitatorVerifyResult;
      try {
        verifyRes = await callFacilitatorVerify(facilitatorPayload, paymentRequirements);
      } catch (err: any) {
        console.warn("[x402] Facilitator /verify failed:", err?.message || err);
        if (!isPaymentRejection(err)) {
          return paymentServiceDown(c, "The payment service could not be reached. You have not been charged. Please try again soon.");
        }
        return returnPaymentChallenge(
          c,
          "x402 facilitator verification failed. Please retry or submit a Base Mainnet USDC transaction hash.",
          err?.message,
        );
      }

      if (!verifyRes || !verifyRes.isValid) {
        return returnPaymentChallenge(
          c,
          `x402 payment payload rejected by facilitator: ${verifyRes?.invalidReason || "invalid signature or insufficient amount"}.`,
        );
      }

      c.set("x402.verified", true);
      c.set("x402.paymentMethod", "facilitator");
      if (verifyRes.payer) {
        c.set("x402.payer", verifyRes.payer);
      }

      await next();

      // Two-phase settlement: only settle through facilitator when downstream tool succeeded (2xx)
      if (c.res && c.res.status >= 200 && c.res.status < 300) {
        try {
          const settleRes = await callFacilitatorSettle(facilitatorPayload, paymentRequirements);
          if (settleRes && settleRes.success) {
            await recordSettledTransaction(settleRes.transaction);
            const paymentId = settleRes.transaction || authKey;
            if (paymentId) {
              await recordSale({
                txHash: paymentId,
                tool: paidTool(c),
                amountUnits: requiredUnits.toString(),
                payer: settleRes.payer || verifyRes.payer,
                payTo: configuredRecipient,
                method: "signed",
              });
            } else {
              console.error("[ledger] NOT SAVED: a payment was collected without a transaction hash for", paidTool(c));
            }
            const v2Settlement = {
              x402Version: 2,
              success: true,
              settled: true,
              network: settleRes.network || "eip155:8453",
              transaction: settleRes.transaction || null,
              txHash: settleRes.transaction || null,
              payer: settleRes.payer || verifyRes.payer || null,
              payTo: configuredRecipient,
              token: USDC_CONTRACT_BASE,
              amountUnits: requiredUnits.toString(),
              timestamp: new Date().toISOString(),
            };
            const base64Settlement = Buffer.from(JSON.stringify(v2Settlement)).toString("base64");
            c.header("PAYMENT-RESPONSE", base64Settlement);
            c.header("Payment-Response", base64Settlement);
            c.header("X-Payment-Settled", "true");
          } else {
            console.error("[x402] Facilitator /settle rejected:", settleRes?.errorReason || "unknown");
            c.header("X-Payment-Settled", "false");
            c.res = returnPaymentChallenge(
              c,
              `x402 facilitator settlement failed: ${settleRes?.errorReason || "settlement rejected"}.`,
            );
            return;
          }
        } catch (err: any) {
          console.error("[x402] Facilitator /settle error:", err?.message || err);
          c.header("X-Payment-Settled", "false");
          c.res = isPaymentRejection(err)
            ? returnPaymentChallenge(c, "x402 facilitator settlement error.", err?.message)
            : paymentServiceDown(c, "The payment service did not confirm this payment. Check your wallet before you sign a new one.");
          return;
        }
      } else {
        c.header("X-Payment-Settled", "false");
      }
      return;
    } finally {
      if (authKey) inFlightHashes.delete(authKey);
    }
  }

  // ── Route C: Direct On-Chain Transaction Verification ──
  const txHash = paymentHeader!.trim();

  // Validate format of transaction hash: 0x-prefixed 64-hex-character string
  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    return returnPaymentChallenge(
      c,
      "Invalid transaction hash format. Expected 0x-prefixed 64-character hex string.",
    );
  }

  // 1. Replay Protection: reject if hash has already been consumed or is actively processing
  const normalizedHash = txHash.toLowerCase();
  const usedMessage = "Transaction hash has already been used (replay protection).";
  // Claim it before the first await, or two requests at the same moment both get through.
  if (inFlightHashes.has(normalizedHash)) return alreadyUsed(c, usedMessage);
  inFlightHashes.add(normalizedHash);

  let receipt;
  try {
    if (await activeReplayStore.has(normalizedHash)) return alreadyUsed(c, usedMessage);

    try {
      receipt = await fetchReceipt(txHash as `0x${string}`);
    } catch (err: any) {
      console.warn("[x402] Failed to fetch transaction receipt on Base:", err?.message || err);
      return returnPaymentChallenge(
        c,
        "Unable to verify transaction receipt on Base mainnet. Transaction may be unconfirmed or invalid.",
        err?.message,
      );
    }

    // 2. Transaction Status Check
    if (!receipt || receipt.status !== "success") {
      return returnPaymentChallenge(
        c,
        "Transaction on Base has not succeeded or receipt status is not success.",
        receipt ? { status: receipt.status, blockNumber: receipt.blockNumber?.toString() } : undefined,
      );
    }

    // 3. Log Filtering & Decoding for ERC-20 USDC Transfer
    const configuredRecipient =
      config.x402WalletAddress || process.env.EVM_WALLET_ADDRESS || EXPECTED_RECIPIENT;

    let validTransferFound = false;
    let transferDetails: { from: string; to: string; value: string } | null = null;

    for (const log of receipt.logs ?? []) {
      if (log.address.toLowerCase() !== USDC_CONTRACT_BASE.toLowerCase()) {
        continue;
      }

      try {
        const decoded = decodeEventLog({
          abi: [transferEventAbi],
          data: log.data,
          topics: log.topics,
        });

        if (decoded.eventName === "Transfer" && decoded.args) {
          const { from, to, value } = decoded.args as {
            from: string;
            to: string;
            value: bigint;
          };

          const recipientMatches =
            to.toLowerCase() === EXPECTED_RECIPIENT.toLowerCase() ||
            to.toLowerCase() === configuredRecipient.toLowerCase();

          if (recipientMatches && value >= requiredUnits) {
            validTransferFound = true;
            transferDetails = {
              from,
              to,
              value: value.toString(),
            };
            break;
          }
        }
      } catch {
        // Continue inspecting subsequent logs
        continue;
      }
    }

    if (!validTransferFound) {
      return returnPaymentChallenge(
        c,
        `No valid ERC-20 USDC transfer to ${EXPECTED_RECIPIENT} of at least ${requiredUsdcFormatted} USDC found in transaction logs.`,
      );
    }

    // Mark payment verified on context for downstream route handlers
    c.set("x402.verified", true);
    c.set("x402.txHash", txHash);
    if (transferDetails) {
      c.set("x402.transfer", transferDetails);
    }

    console.log(
      `[x402] Verified Base USDC transfer: ${txHash} from ${transferDetails?.from} to ${transferDetails?.to} (amount: ${transferDetails?.value}, block: ${receipt.blockNumber})`,
    );

    // Phase 2: Execute downstream handler
    await next();

    // Phase 3: Two-Phase Commit - Commit transaction hash ONLY upon successful 2xx response
    if (c.res && c.res.status >= 200 && c.res.status < 300) {
      const isNew = await activeReplayStore.add(normalizedHash, {
        from: transferDetails?.from,
        to: transferDetails?.to,
        value: transferDetails?.value,
        blockNumber: receipt.blockNumber?.toString(),
      });
      if (!isNew) {
        c.res = alreadyUsed(c, usedMessage);
        return;
      }
      await recordSale({
        txHash: normalizedHash,
        tool: paidTool(c),
        amountUnits: transferDetails!.value,
        payer: transferDetails!.from,
        payTo: transferDetails!.to,
        method: "transfer",
      });

      const configuredRecipient =
        config.x402WalletAddress || process.env.EVM_WALLET_ADDRESS || EXPECTED_RECIPIENT;
      const v2Settlement = {
        x402Version: 2,
        settled: true,
        network: "eip155:8453",
        txHash,
        payTo: configuredRecipient,
        token: USDC_CONTRACT_BASE,
        amountUnits: transferDetails?.value || MIN_AMOUNT_UNITS.toString(),
        timestamp: new Date().toISOString(),
      };
      const base64Settlement = Buffer.from(JSON.stringify(v2Settlement)).toString("base64");
      c.header("PAYMENT-RESPONSE", base64Settlement);
      c.header("Payment-Response", base64Settlement);
      c.header("X-Payment-Settled", "true");
    } else {
      c.header("X-Payment-Settled", "false");
    }
    return;
  } finally {
    inFlightHashes.delete(normalizedHash);
  }
}

// Export typed Hono middleware handler
export const x402PaymentMiddleware: MiddlewareHandler = async (c: Context, next: Next) => {
  return handleX402(c, next);
};

export const x402Middleware = x402PaymentMiddleware;
