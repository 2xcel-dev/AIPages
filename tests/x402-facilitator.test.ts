import test from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import {
  x402PaymentMiddleware,
  setFacilitatorClientForTesting,
  type X402FacilitatorClient,
} from "../src/middleware/x402.js";

function createTestApp(downstreamStatus = 200) {
  const app = new Hono();
  app.use("/paid", async (c, next) => {
    c.set("x402.requiredAmountUnits" as any, 250000n);
    return next();
  });
  app.use("/paid", x402PaymentMiddleware);
  app.post("/paid", (c) => {
    if (downstreamStatus !== 200) {
      return c.json({ error: "downstream failure" }, downstreamStatus as any);
    }
    return c.json({ ok: true, delivered: "rugcheck-report" }, 200);
  });
  return app;
}

function makeBase64X402Payload(): string {
  return Buffer.from(
    JSON.stringify({
      x402Version: 2,
      scheme: "exact",
      network: "eip155:8453",
      payload: {
        signature: "0x" + "ab".repeat(65),
        authorization: {
          from: "0x1111111111111111111111111111111111111111",
          to: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
          value: "250000",
        },
      },
    }),
  ).toString("base64");
}

test("x402 Coinbase Bazaar EIP-3009 metadata & facilitator settlement", async (t) => {
  t.afterEach(() => {
    setFacilitatorClientForTesting(null);
  });

  await t.test("402 challenge includes Base USDC EIP-3009 extra.name='USD Coin' and extra.version='2'", async () => {
    const app = createTestApp();
    const res = await app.request("/paid", { method: "POST" });
    assert.equal(res.status, 402);

    const body = (await res.json()) as any;
    assert.equal(body.accepts[0].extra.name, "USD Coin");
    assert.equal(body.accepts[0].extra.version, "2");

    const headerB64 = res.headers.get("PAYMENT-REQUIRED");
    assert.ok(headerB64);
    const decoded = JSON.parse(Buffer.from(headerB64, "base64").toString("utf-8"));
    assert.equal(decoded.accepts[0].extra.name, "USD Coin");
    assert.equal(decoded.accepts[0].extra.version, "2");
  });

  await t.test("verifies and settles standard base64 PAYMENT-SIGNATURE via facilitator on 200", async () => {
    let verifyCalls = 0;
    let settleCalls = 0;
    const client: X402FacilitatorClient = {
      async verify(_payload, requirements: any) {
        verifyCalls += 1;
        assert.equal(requirements.extra.name, "USD Coin");
        assert.equal(requirements.extra.version, "2");
        assert.equal(requirements.amount, "250000");
        return { isValid: true, payer: "0x1111111111111111111111111111111111111111" };
      },
      async settle() {
        settleCalls += 1;
        return {
          success: true,
          transaction: "0x" + "cd".repeat(32),
          network: "eip155:8453",
          payer: "0x1111111111111111111111111111111111111111",
        };
      },
    };
    setFacilitatorClientForTesting(client);

    const app = createTestApp(200);
    const res = await app.request("/paid", {
      method: "POST",
      headers: { "PAYMENT-SIGNATURE": makeBase64X402Payload() },
    });

    assert.equal(res.status, 200);
    assert.equal(verifyCalls, 1);
    assert.equal(settleCalls, 1);
    assert.equal(res.headers.get("X-Payment-Settled"), "true");

    const paymentResp = res.headers.get("PAYMENT-RESPONSE");
    assert.ok(paymentResp);
    const decoded = JSON.parse(Buffer.from(paymentResp, "base64").toString("utf-8"));
    assert.equal(decoded.success, true);
    assert.equal(decoded.transaction, "0x" + "cd".repeat(32));
  });

  await t.test("rejects with 402 when facilitator /verify returns isValid=false", async () => {
    let settleCalls = 0;
    setFacilitatorClientForTesting({
      async verify() {
        return { isValid: false, invalidReason: "insufficient_balance" };
      },
      async settle() {
        settleCalls += 1;
        return { success: true };
      },
    });

    const app = createTestApp(200);
    const res = await app.request("/paid", {
      method: "POST",
      headers: { "PAYMENT-SIGNATURE": makeBase64X402Payload() },
    });

    assert.equal(res.status, 402);
    assert.equal(settleCalls, 0);
    const body = (await res.json()) as any;
    assert.match(body.message, /insufficient_balance/);
  });

  await t.test("skips facilitator /settle when downstream tool fails with 500", async () => {
    let settleCalls = 0;
    setFacilitatorClientForTesting({
      async verify() {
        return { isValid: true, payer: "0x1111111111111111111111111111111111111111" };
      },
      async settle() {
        settleCalls += 1;
        return { success: true };
      },
    });

    const app = createTestApp(500);
    const res = await app.request("/paid", {
      method: "POST",
      headers: { "PAYMENT-SIGNATURE": makeBase64X402Payload() },
    });

    assert.equal(res.status, 500);
    assert.equal(settleCalls, 0);
    assert.equal(res.headers.get("X-Payment-Settled"), "false");
  });

  await t.test("returns 402 and does not leak 200 payload if facilitator /settle fails", async () => {
    setFacilitatorClientForTesting({
      async verify() {
        return { isValid: true, payer: "0x1111111111111111111111111111111111111111" };
      },
      async settle() {
        return { success: false, errorReason: "nonce_already_used" };
      },
    });

    const app = createTestApp(200);
    const res = await app.request("/paid", {
      method: "POST",
      headers: { "PAYMENT-SIGNATURE": makeBase64X402Payload() },
    });

    assert.equal(res.status, 402);
    const body = (await res.json()) as any;
    assert.equal(body.delivered, undefined);
    assert.match(body.message, /nonce_already_used/);
  });
});
