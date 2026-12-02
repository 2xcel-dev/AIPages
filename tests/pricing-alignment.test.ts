import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";
import { DISCOVERED_GEMINI_TOOLS } from "../src/data/discoveredTools.js";
import { app } from "../src/index.js";

describe("Catalog & 4-Tier Rationalized Pricing Alignment", () => {
  it("verifies all canonical AUS tools have clean cent-based pricing without fractional cents", () => {
    assert.equal(CANONICAL_AUS_TOOLS.length, 21, "Expected 21 wired canonical AUS tools");
    for (const tool of CANONICAL_AUS_TOOLS) {
      const cost = tool.pricing?.costPerCall;
      assert.ok(typeof cost === "number", `Expected number price for ${tool.namespace}`);
      const microUnits = Math.round(cost * 1_000_000);
      assert.equal(
        microUnits % 10_000,
        0,
        `Tool ${tool.namespace} price $${cost} is not an integer cent value`
      );
      assert.ok(
        cost === 0 || cost >= 0.02,
        `Tool ${tool.namespace} price $${cost} must be $0.00 or >= $0.02`
      );
    }
  });

  it("verifies all 24 discovered tools have clean cent-based pricing ($0.02, $0.05, $0.15)", () => {
    assert.equal(DISCOVERED_GEMINI_TOOLS.length, 24, "Expected 24 discovered tools");
    const allowedPrices = new Set([0.02, 0.05, 0.15]);
    for (const tool of DISCOVERED_GEMINI_TOOLS) {
      const cost = tool.pricing?.costPerCall;
      assert.ok(typeof cost === "number", `Expected number price for ${tool.namespace}`);
      assert.ok(
        allowedPrices.has(cost),
        `Tool ${tool.namespace} price $${cost} is not one of the standardized tiers [0.02, 0.05, 0.15]`
      );
    }
  });

  it("verifies RFC 9309 API catalog returns correct pricing and payment minor units", async () => {
    const res = await app.request("/.well-known/api-catalog");
    assert.equal(res.status, 200);
    const catalog = await res.json();
    assert.ok(Array.isArray(catalog.linkset), "Expected catalog linkset array");

    for (const item of catalog.linkset) {
      const cost = item["x402:pricing"]?.costPerCall ?? 0;
      const expectedMinor = String(Math.round(cost * 1_000_000));
      assert.equal(
        item["x402:payment"]?.amountMinorUnits,
        expectedMinor,
        `Mismatch in minor units for ${item.anchor}`
      );
      assert.equal(item["x402:payment"]?.asset, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
      assert.equal(item["x402:payment"]?.network, "eip155:8453");
    }
  });

  it("verifies /.well-known/x402.json manifest uses clean cent prices and USDC", async () => {
    const res = await app.request("/.well-known/x402.json");
    assert.equal(res.status, 200);
    const manifest = await res.json();
    assert.ok(Array.isArray(manifest.services), "Expected services array in x402 manifest");

    for (const s of manifest.services) {
      const cost = s.pricing?.costPerCall ?? 0;
      assert.equal(s.price_atomic, Math.round(cost * 1_000_000));
      assert.equal(s.network_id, "eip155:8453");
      assert.equal(s.asset, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
    }
  });
});
