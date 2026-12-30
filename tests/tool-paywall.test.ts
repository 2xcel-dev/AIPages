import test from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/index.js";
import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";

// Every built AUS tool must answer the x402 gate correctly, with no payment attached:
// - paid tools return HTTP 402 with a Base USDC challenge at the tool's listed price,
// - disabled sandbox tools return HTTP 503 and never issue a payment challenge,
// - removed tools are not found and never issue a payment challenge.
const DISABLED = new Set(["net.2xcel.aus.sandbox-execution", "net.2xcel.aus.sandbox-runner"]);
const TREASURY = "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b";
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

function toAtomic(usd: number): string {
  return String(Math.round(usd * 1_000_000));
}

test("every built AUS tool answers the x402 gate correctly", async (t) => {
  for (const tool of CANONICAL_AUS_TOOLS) {
    const slug = String(tool.endpointUrl).split("/tool/")[1];
    await t.test(`${tool.name} (${slug})`, async () => {
      const res = await app.request(`http://localhost/tool/${slug}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });

      if (tool.status === "rejected") {
        assert.equal(res.status, 404, `${tool.name} is removed`);
        assert.equal(res.headers.get("PAYMENT-REQUIRED"), null, `${tool.name} must not issue a payment challenge`);
        return;
      }

      if (DISABLED.has(tool.namespace)) {
        assert.equal(res.status, 503, `${tool.name} must be 503 while disabled`);
        assert.equal(res.headers.get("PAYMENT-REQUIRED"), null, `${tool.name} must not issue a payment challenge`);
        return;
      }

      if (tool.pricing?.model === "free") {
        // Free tools answer without a payment challenge (400 is fine for empty input).
        assert.notEqual(res.status, 402, `${tool.name} is free and must not require payment`);
        return;
      }

      assert.equal(res.status, 402, `${tool.name} must return a 402 challenge`);
      const header = res.headers.get("PAYMENT-REQUIRED");
      assert.ok(header, `${tool.name} must send a PAYMENT-REQUIRED header`);
      const challenge = JSON.parse(Buffer.from(header, "base64").toString("utf-8"));
      const accept = challenge.accepts[0];
      assert.equal(accept.network, "eip155:8453");
      assert.equal(accept.asset, USDC);
      assert.equal(accept.payTo, TREASURY);
      assert.equal(accept.amount, toAtomic(tool.pricing!.costPerCall!), `${tool.name} price must match its listing`);
      // v2 accepts use the amount field only; the legacy amount-required field must be absent.
      assert.ok(accept.amount, "v2 accepts must carry the amount field");
      assert.equal(Object.keys(accept).some((k) => /AmountRequired/i.test(k)), false);
    });
  }
});
