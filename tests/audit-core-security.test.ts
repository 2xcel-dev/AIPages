/**
 * TDD Audit Suite 1: Core Security, Quarantine, Rate Limiting, Crypto Auth,
 * Free-Tier Quota, x402 Nonce Parsing, Egress Guard IPv6, and Invocation Edge Cases.
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { Hono } from "hono";
import { privateKeyToAccount } from "viem/accounts";
import { keccak256 } from "viem";

import {
  quarantineStatus,
  recordRequest,
  recordError,
  startAnomalyCleanup,
} from "../src/anomaly.js";
import {
  MongoRateStore,
  slidingWindowAsync,
  setRateLimitStore,
} from "../src/rate-limit.js";
import { canonicalString, verifyCallerIdentity } from "../src/verification.js";
import {
  recoverInvokeSigner,
  EIP712_DOMAIN,
  EIP712_TYPES,
  EIP712_PRIMARY_TYPE,
} from "../src/eip712.js";
import { config } from "../src/config.js";
import { parseNonceToBigInt } from "../src/middleware/x402.js";
import {
  guardTargetUrl,
  pinnedRequest,
  readBodyWithLimit,
  ResponseLimitError,
} from "../src/egress-guard.js";
import { InMemoryToolStore } from "../src/db.js";
import ingress, { setStore } from "../src/invocation.js";

describe("Audit Suite 1: Core Security & Protocol Gates", () => {
  describe("1. Behavioral Anomaly & Quarantine (src/anomaly.ts)", () => {
    it("allows normal traffic when quarantineStatus is checked before recordRequest", () => {
      const id = `norm_${Date.now()}`;
      for (let i = 0; i < 4; i++) {
        assert.equal(quarantineStatus(id).quarantined, false);
        assert.equal(recordRequest(id).quarantined, false);
      }
      assert.equal(quarantineStatus(id).quarantined, false);
    });

    it("accumulates errors across requests even when quarantineStatus() runs before each request", () => {
      const id = `err_storm_${Date.now()}`;
      // Default ERROR_MAX is 20; simulate invocation.ts calling quarantineStatus -> recordRequest -> recordError
      let triggered = false;
      for (let i = 0; i < 25; i++) {
        const q = quarantineStatus(id);
        if (q.quarantined) {
          triggered = true;
          break;
        }
        recordRequest(id);
        const errStatus = recordError(id);
        if (errStatus.quarantined) {
          triggered = true;
          break;
        }
      }
      assert.equal(triggered, true, "Error storm must trigger quarantine across sequential requests");
      const active = quarantineStatus(id);
      assert.equal(active.quarantined, true);
      assert.ok((active.remainingSec ?? 0) > 0);
    });

    it("accumulates burst requests when quarantineStatus() runs before each recordRequest()", () => {
      const id = `burst_${Date.now()}`;
      // Default BURST_MAX is 120
      let quarantinedAt = -1;
      for (let i = 1; i <= 125; i++) {
        if (quarantineStatus(id).quarantined) {
          quarantinedAt = i;
          break;
        }
        const r = recordRequest(id);
        if (r.quarantined) {
          quarantinedAt = i;
          break;
        }
      }
      assert.equal(quarantinedAt, 120, "Burst quarantine should trigger on request #120");
      assert.equal(quarantineStatus(id).quarantined, true);
    });

    it("preserves escalation level (x2 duration) after an initial quarantine expires and handles empty keys safely", () => {
      assert.equal(quarantineStatus("").quarantined, false);

      const id = `escalate_${Date.now()}`;
      const realNow = Date.now;
      let fakeNow = realNow();
      Date.now = () => fakeNow;
      try {
        // First offense -> 300s (base)
        let firstStatus = { quarantined: false as boolean, remainingSec: 0 as number | undefined };
        for (let i = 0; i < 20; i++) {
          firstStatus = recordError(id);
        }
        assert.equal(firstStatus.quarantined, true);
        const firstDuration = firstStatus.remainingSec ?? 0;
        assert.ok(firstDuration >= 300);

        // Advance past first quarantine expiry
        fakeNow += (firstDuration + 5) * 1000;
        assert.equal(quarantineStatus(id).quarantined, false);

        // Second offense -> must escalate x2 (600s)
        let secondStatus = { quarantined: false as boolean, remainingSec: 0 as number | undefined };
        for (let i = 0; i < 20; i++) {
          secondStatus = recordError(id);
        }
        assert.equal(secondStatus.quarantined, true);
        assert.equal(
          secondStatus.remainingSec,
          firstDuration * 2,
          "Second offense after expiry must double quarantine duration",
        );
      } finally {
        Date.now = realNow;
      }
    });

    it("startAnomalyCleanup does NOT prematurely delete an actively quarantined caller", async () => {
      const id = `cleanup_active_${Date.now()}`;
      for (let i = 0; i < 20; i++) {
        recordError(id);
      }
      assert.equal(quarantineStatus(id).quarantined, true);

      const stop = startAnomalyCleanup(15);
      try {
        await new Promise((r) => setTimeout(r, 45));
        assert.equal(
          quarantineStatus(id).quarantined,
          true,
          "Cleanup timer must not evict an active quarantine whose requests[] was cleared",
        );
      } finally {
        stop();
      }
    });
  });

  describe("2. MongoRateStore & slidingWindowAsync (src/rate-limit.ts)", () => {
    afterEach(() => {
      setRateLimitStore(null);
    });

    it("correctly sums counts across buckets using MongoDB v6 direct document return shape", async () => {
      // Real MongoDB Node Driver v6 returns the document directly (not { value: doc }),
      // and countDocuments() counts documents rather than summing `doc.count`.
      const docs: Array<{ key: string; windowStart: number; count: number; expiresAt: Date }> = [];
      const realV6MockColl = {
        async findOneAndUpdate(filter: any, update: any, _opts: any) {
          let doc = docs.find((d) => d.key === filter.key && d.windowStart === filter.windowStart);
          if (!doc) {
            doc = {
              key: filter.key,
              windowStart: filter.windowStart,
              count: 0,
              expiresAt: update.$setOnInsert.expiresAt,
            };
            docs.push(doc);
          }
          doc.count += update.$inc.count;
          // MongoDB v6 returns the document directly (no `.value` wrapper)
          return doc;
        },
        find(filter: any) {
          const minWs = filter.windowStart?.$gte ?? 0;
          const matched = docs.filter((d) => d.key === filter.key && d.windowStart >= minWs);
          return {
            async toArray() {
              return matched;
            },
          };
        },
        async countDocuments(filter: any) {
          // Real MongoDB countDocuments returns number of matching DOCUMENTS (1 bucket doc!)
          const minWs = filter.windowStart?.$gte ?? 0;
          return docs.filter((d) => d.key === filter.key && d.windowStart >= minWs).length;
        },
        async deleteMany(filter: any) {
          for (let i = docs.length - 1; i >= 0; i--) {
            if (docs[i].key === filter.key) docs.splice(i, 1);
          }
        },
        async createIndex() {},
      };

      const store = new MongoRateStore(realV6MockColl as any);
      assert.equal(await store.increment("agent-v6", 60_000), 1);
      assert.equal(await store.increment("agent-v6", 60_000), 2);
      assert.equal(await store.increment("agent-v6", 60_000), 3);
      assert.equal(await store.get("agent-v6", 60_000), 3);

      await store.reset("agent-v6");
      assert.equal(await store.get("agent-v6", 60_000), 0);
    });

    it("falls back to in-memory slidingWindow when upstream persistent store throws", async () => {
      const brokenStore = {
        async increment() {
          throw new Error("MongoNetworkTimeoutError: connection timed out");
        },
        async get() {
          throw new Error("MongoNetworkTimeoutError");
        },
        async reset() {},
      };
      setRateLimitStore(brokenStore);

      const key = `fallback_${Date.now()}`;
      const r1 = await slidingWindowAsync(key, 2, 60_000);
      const r2 = await slidingWindowAsync(key, 2, 60_000);
      const r3 = await slidingWindowAsync(key, 2, 60_000);
      assert.equal(r1.allowed, true);
      assert.equal(r2.allowed, true);
      assert.equal(r3.allowed, false);
    });
  });

  describe("3. Caller Cryptographic Verification & EIP-712 (src/verification.ts, src/eip712.ts)", () => {
    const mutConfig = config as {
      agentKeys: Record<string, { publicKey?: string; secret?: string; address?: string }> | null;
      requireSignature: boolean;
    };
    const origKeys = mutConfig.agentKeys;
    const origReq = mutConfig.requireSignature;

    afterEach(() => {
      mutConfig.agentKeys = origKeys;
      mutConfig.requireSignature = origReq;
    });

    it("verifies valid HMAC, Ed25519, and EIP-712 signatures", async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const ts = String(nowSec);
      const body = new TextEncoder().encode(JSON.stringify({ hello: "world" }));
      const pathAndQuery = "/api/invoke/test?foo=1";

      // Ed25519 keypair
      const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
      const pubDerB64 = (publicKey.export({ format: "der", type: "spki" }) as Buffer).toString("base64");

      // EIP-712 wallet
      const wallet = privateKeyToAccount(
        "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
      );

      mutConfig.agentKeys = {
        "hmac-agent": { secret: "top-secret-key" },
        "ed-agent": { publicKey: pubDerB64 },
        "wallet-agent": { address: wallet.address },
      };
      mutConfig.requireSignature = true;

      const canon = canonicalString(ts, "POST", pathAndQuery, body);

      // 1. Valid HMAC
      const hmacSig = crypto.createHmac("sha256", "top-secret-key").update(canon).digest("hex");
      const rHmac = await verifyCallerIdentity({
        agentId: "hmac-agent",
        timestamp: ts,
        signature: hmacSig,
        eip712Signature: undefined,
        method: "POST",
        pathAndQuery,
        bodyBytes: body,
      });
      assert.equal(rHmac.ok, true);

      // 2. Valid Ed25519
      const edSig = crypto.sign(null, Buffer.from(canon, "utf8"), privateKey).toString("base64url");
      const rEd = await verifyCallerIdentity({
        agentId: "ed-agent",
        timestamp: ts,
        signature: edSig,
        eip712Signature: undefined,
        method: "POST",
        pathAndQuery,
        bodyBytes: body,
      });
      assert.equal(rEd.ok, true);

      // 3. Valid EIP-712
      const eipSig = await wallet.signTypedData({
        domain: { ...EIP712_DOMAIN, chainId: BigInt(EIP712_DOMAIN.chainId) },
        types: EIP712_TYPES,
        primaryType: EIP712_PRIMARY_TYPE,
        message: {
          agentId: "wallet-agent",
          timestamp: BigInt(nowSec),
          method: "POST",
          path: pathAndQuery,
          bodyHash: keccak256(body),
        },
      });
      const rWallet = await verifyCallerIdentity({
        agentId: "wallet-agent",
        timestamp: ts,
        signature: undefined,
        eip712Signature: eipSig,
        method: "POST",
        pathAndQuery,
        bodyBytes: body,
      });
      assert.equal(rWallet.ok, true);
    });

    it("rejects empty, malformed, expired, or wrong-algorithm keys cleanly without throwing", async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const body = new Uint8Array(0);

      // RSA SPKI public key (valid SPKI DER, wrong algorithm for Ed25519 edVerify(null, ...))
      const { publicKey: rsaPub } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
      const rsaDerB64 = (rsaPub.export({ format: "der", type: "spki" }) as Buffer).toString("base64");

      mutConfig.agentKeys = {
        "rsa-misconfig": { publicKey: rsaDerB64 },
        "hmac-agent": { secret: "secret" },
      };
      mutConfig.requireSignature = true;

      // Missing agentId
      const rNoAgent = await verifyCallerIdentity({
        agentId: "",
        timestamp: String(nowSec),
        signature: "abcd",
        eip712Signature: undefined,
        method: "POST",
        pathAndQuery: "/",
        bodyBytes: body,
      });
      assert.equal(rNoAgent.ok, false);

      // Wrong key type (RSA instead of Ed25519) must NOT throw ERR_CRYPTO_INVALID_DIGEST
      const rRsa = await verifyCallerIdentity({
        agentId: "rsa-misconfig",
        timestamp: String(nowSec),
        signature: Buffer.alloc(64).toString("base64url"),
        eip712Signature: undefined,
        method: "POST",
        pathAndQuery: "/",
        bodyBytes: body,
      });
      assert.equal(rRsa.ok, false);

      // Non-finite timestamp in recoverInvokeSigner must NOT throw BigInt(NaN) RangeError
      const rNanTs = await recoverInvokeSigner({
        agentId: "wallet-agent",
        timestampSec: Number.NaN,
        method: "POST",
        pathAndQuery: "/",
        bodyBytes: body,
        signature: "0x" + "11".repeat(65),
      });
      assert.equal(rNanTs.ok, false);
    });
  });

  describe("4. FreeTierManager (src/free-tier.ts)", () => {
    const usageFile = path.join(process.env.AIPAGES_DATA_DIR!, "free_tier_usage.json");

    it("handles corrupted/non-numeric persisted counts without string concatenation or NaN", async () => {
      const dir = path.dirname(usageFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const backup = fs.existsSync(usageFile) ? fs.readFileSync(usageFile, "utf-8") : null;

      try {
        // Write malformed usage file with string numbers, NaN/null, and negative values
        fs.writeFileSync(
          usageFile,
          JSON.stringify({
            string_num_agent: "2",
            bad_val_agent: "not-a-number",
            negative_agent: -10,
          }),
          "utf-8",
        );

        // Fresh import with cache-busting query string to exercise constructor load()
        const mod = await import(`../src/free-tier.js?t=${Date.now()}`);
        const mgr = mod.freeTierManager;

        // "2" must be parsed as numeric 2 -> next is 3 (remaining 22), NOT "21" (remaining 4)!
        const r1 = mgr.checkAndConsume("string_num_agent");
        assert.equal(r1.allowed, true);
        assert.equal(typeof r1.current, "number");
        assert.equal(r1.current, 3);
        assert.equal(r1.remaining, 22);

        // Invalid string "not-a-number" must sanitize to 0 -> next is 1 (remaining 24)
        const r2 = mgr.checkAndConsume("bad_val_agent");
        assert.equal(r2.allowed, true);
        assert.equal(r2.current, 1);
        assert.equal(r2.remaining, 24);

        // Empty identifier falls back cleanly
        const rEmpty = mgr.getUsage("   ");
        assert.equal(Number.isFinite(rEmpty.remaining), true);
      } finally {
        if (backup !== null) fs.writeFileSync(usageFile, backup, "utf-8");
        else if (fs.existsSync(usageFile)) fs.unlinkSync(usageFile);
      }
    });
  });

  describe("5. x402 Voucher Nonce Parser (src/middleware/x402.ts)", () => {
    it("parses valid integers, hex strings, and RFC 4122 UUIDs", () => {
      assert.equal(parseNonceToBigInt(0), 0n);
      assert.equal(parseNonceToBigInt(42), 42n);
      assert.equal(parseNonceToBigInt("12345"), 12345n);
      assert.equal(parseNonceToBigInt("0x1a2b"), 0x1a2bn);
      assert.equal(
        parseNonceToBigInt("123e4567-e89b-12d3-a456-426614174000"),
        BigInt("0x123e4567e89b12d3a456426614174000"),
      );
    });

    it("rejects negative numbers, floats, NaN, empty strings, and arbitrary non-hex text", () => {
      assert.throws(() => parseNonceToBigInt(-1), /Invalid nonce/i);
      assert.throws(() => parseNonceToBigInt("-5"), /Invalid nonce/i);
      assert.throws(() => parseNonceToBigInt(1.5), /Invalid nonce/i);
      assert.throws(() => parseNonceToBigInt(Number.NaN), /Invalid nonce/i);
      assert.throws(() => parseNonceToBigInt(""), /Invalid nonce/i);
      assert.throws(() => parseNonceToBigInt("hello world"), /Invalid nonce/i);
      assert.throws(() => parseNonceToBigInt("not-a-valid-nonce!"), /Invalid nonce/i);
    });
  });

  describe("6. Egress Guard IPv6 Literals & Body Limit (src/egress-guard.ts)", () => {
    it("blocks bracketed private IPv6 [::1] with SSRF reason and allows bracketed public IPv6 without invalid IP SNI", async () => {
      const blocked = await guardTargetUrl("http://[::1]:8080/admin");
      assert.equal(blocked.ok, false);
      assert.match(blocked.reason || "", /private|reserved|SSRF/i);

      const allowed = await guardTargetUrl("https://[2606:4700:4700::1111]/dns-query");
      assert.equal(allowed.ok, true);
      assert.equal(allowed.target?.address, "2606:4700:4700::1111");

      const bad = await guardTargetUrl("");
      assert.equal(bad.ok, false);
    });

    it("enforces timeout and ResponseLimitError on upstream response streams", async () => {
      const bigChunk = new Uint8Array(2048);
      const stream = new ReadableStream<Uint8Array>({
        start(ctrl) {
          ctrl.enqueue(bigChunk);
          ctrl.close();
        },
      });
      await assert.rejects(() => readBodyWithLimit(stream, 512), ResponseLimitError);

      // Timeout against non-responding local TCP server
      const srv = http.createServer((_req, _res) => {
        // intentionally hang
      });
      await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
      const port = (srv.address() as any).port;
      try {
        await assert.rejects(
          () =>
            pinnedRequest(
              {
                protocol: "http:",
                hostname: "127.0.0.1",
                port,
                path: "/hang",
                address: "127.0.0.1",
              },
              { method: "GET", headers: {}, maxResponseBytes: 1024, timeoutMs: 80 },
            ),
          /timed out/i,
        );
      } finally {
        srv.close();
      }
    });
  });

  describe("7. Invocation Gateway Malformed JSON & Upstream Facilitator Failure (src/invocation.ts)", () => {
    it("rejects malformed application/json body with 400 even when tool schema is unconstrained", async () => {
      const store = new InMemoryToolStore();
      await store.upsert({
        namespace: "test.unconstrained.echo",
        name: "echo",
        description: "Unconstrained tool schema test",
        schema: {},
        connectionType: "http",
        healthStatus: "active",
        status: "active",
        pricing: { model: "free", costPerCall: 0 },
        updatedAt: new Date(),
      });
      setStore(store);

      const testApp = new Hono();
      testApp.route("/api/invoke", ingress);

      const res = await testApp.request("/api/invoke/test.unconstrained.echo", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Agent-ID": "json-test-agent",
        },
        body: '{"broken_json": ',
      });

      assert.equal(res.status, 400, "Malformed JSON payload must return HTTP 400");
    });

    it("handles upstream facilitator /supported failure cleanly with 402/502 instead of unhandled 500", async () => {
      const deadFacilitator = http.createServer((_req, res) => {
        res.writeHead(503, { "Content-Type": "text/plain" });
        res.end("Facilitator Unavailable");
      });
      await new Promise<void>((r) => deadFacilitator.listen(0, "127.0.0.1", r));
      const port = (deadFacilitator.address() as any).port;

      const mutCfg = config as { x402FacilitatorUrl: string };
      const origUrl = mutCfg.x402FacilitatorUrl;
      mutCfg.x402FacilitatorUrl = `http://127.0.0.1:${port}`;

      try {
        const store = new InMemoryToolStore();
        await store.upsert({
          namespace: "test.paid.tool",
          name: "paid_tool",
          description: "Paid tool testing facilitator failure handling",
          schema: { type: "object", properties: {} },
          connectionType: "http",
          endpointUrl: "https://example.com/api",
          healthStatus: "active",
          status: "active",
          pricing: { model: "paid", costPerCall: 0.25 },
          updatedAt: new Date(),
        });
        setStore(store);

        const testApp = new Hono();
        testApp.route("/api/invoke", ingress);

        const payloadObj = { x402Version: 2, scheme: "exact", network: "eip155:8453", payload: {} };
        const b64Payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64");

        // 1. Raw JSON X-PAYMENT reaches ensureX402Server() which hits the 503 facilitator
        const resJson = await testApp.request("/api/invoke/test.paid.tool", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Agent-ID": "paid-test-agent",
            "X-PAYMENT": JSON.stringify(payloadObj),
          },
          body: "{}",
        });
        assert.notEqual(resJson.status, 500, "Facilitator outage on raw JSON X-PAYMENT must not throw unhandled 500");
        const jsonErr = (await resJson.json()) as Record<string, unknown>;
        assert.ok(typeof jsonErr.error === "string");

        // 2. Standard base64 PAYMENT-SIGNATURE must decode as JSON rather than failing as 'not valid JSON'
        const resB64 = await testApp.request("/api/invoke/test.paid.tool", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Agent-ID": "paid-test-agent",
            "PAYMENT-SIGNATURE": b64Payload,
          },
          body: "{}",
        });
        assert.notEqual(resB64.status, 500);
        const b64Body = (await resB64.json()) as Record<string, unknown>;
        assert.equal(
          String(b64Body.description || "").includes("must contain a valid x402 payment payload"),
          false,
          "Base64 PAYMENT-SIGNATURE must be decoded rather than rejected as invalid JSON",
        );
      } finally {
        mutCfg.x402FacilitatorUrl = origUrl;
        deadFacilitator.close();
      }
    });
  });
});
