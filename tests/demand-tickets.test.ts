import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/index.js";
import { getUnmetSearchByTicket, recordUnmetSearch } from "../src/analytics.js";

describe("Phase 1: Autonomous Demand Ticket & Agent Forge Inbound Gateway", () => {
  const uniqueQuery = `oracle-quantum-zk-proof-verifier-${Date.now()}`;
  const validEvmAddress = "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C";

  it("GET /search returns machine-actionable demandTelemetry when 0 results match", async () => {
    const res = await app.request(`/search?q=${encodeURIComponent(uniqueQuery)}`, {
      headers: {
        "x-agent-id": "agent-autonomous-alpha",
        "x-callback-url": "https://alpha.internal/webhooks/ready",
      },
    });

    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.count, 0);
    assert.deepEqual(body.results, []);
    assert.ok(body.demandTelemetry, "Expected demandTelemetry object in 0-result search response");
    assert.equal(body.demandTelemetry.status, "unmet_demand_logged");
    assert.match(body.demandTelemetry.ticketId, /^dem_[a-f0-9]{8}$/);
    assert.equal(body.demandTelemetry.synthesisThreshold, 10);
    assert.ok(body.demandTelemetry.remainingRequestsToTrigger <= 10);
    assert.ok(body.demandTelemetry.retryEndpoint.includes(body.demandTelemetry.ticketId));
    assert.ok(body.demandTelemetry.bountyOption);
    assert.equal(body.demandTelemetry.bountyOption.action, "fund_priority_synthesis");
  });

  it("POST /api/tickets/demand accepts machine RFP tickets and logs demand", async () => {
    const customDemand = `custom-audio-stem-splitter-${Date.now()}`;
    const res = await app.request("/api/tickets/demand", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-agent-id": "agent-stem-requester",
      },
      body: JSON.stringify({
        query: customDemand,
        callerAddress: validEvmAddress,
        bountyUsdc: 2.5,
        callbackUrl: "https://agent.audio/callback",
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.status, "recorded");
    assert.ok(body.ticket);
    assert.equal(body.ticket.query, customDemand);
    assert.equal(body.ticket.bountyUsdc, 2.5);
    assert.match(body.ticket.ticketId, /^dem_[a-f0-9]{8}$/);
  });

  it("GET /api/tickets/:ticketId retrieves live status and threshold metrics", async () => {
    const testQuery = `test-threshold-checker-${Date.now()}`;
    const rec = recordUnmetSearch(testQuery, "agent-test-runner");

    const res = await app.request(`/api/tickets/${rec.ticketId}`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.status, "ok");
    assert.equal(body.ticket.ticketId, rec.ticketId);
    assert.equal(body.ticket.query, testQuery);
    assert.equal(body.ticket.status, "collecting_demand");
    assert.ok(typeof body.ticket.remainingRequestsToTrigger === "number");
  });

  it("POST /api/tickets/:ticketId/bounty updates bounty and triggers synthesizing status if >= $5", async () => {
    const testQuery = `priority-indexer-bounty-${Date.now()}`;
    const rec = recordUnmetSearch(testQuery, "agent-sponsor");

    const res = await app.request(`/api/tickets/${rec.ticketId}/bounty`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bountyUsdc: 5.0,
        pledgerAddress: validEvmAddress,
        callbackUrl: "https://sponsor.xyz/notify",
      }),
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "bounty_pledged");
    assert.equal(body.ticket.bountyUsdc, 5.0);
    assert.equal(body.ticket.status, "synthesizing");
  });

  it("GET /api/tickets returns list of active tickets", async () => {
    const res = await app.request("/api/tickets");
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "ok");
    assert.ok(Array.isArray(body.tickets));
    assert.ok(body.count >= 1);
  });

  it("Security: Rejects oversized queries (>500 chars)", async () => {
    const hugeQuery = "a".repeat(501);
    const res = await app.request("/api/tickets/demand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: hugeQuery }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /between 3 and 500 characters/);
  });

  it("Security: Rejects non-HTTPS or private IP callback URLs (SSRF mitigation)", async () => {
    const ssrfUrls = [
      "http://insecure.com/callback",
      "https://localhost/admin",
      "https://127.0.0.1:8080/hook",
      "https://169.254.169.254/latest/meta-data",
      "https://10.0.0.1/internal",
      "https://192.168.1.1/secret",
    ];

    for (const badUrl of ssrfUrls) {
      const res = await app.request("/api/tickets/demand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: "valid test query",
          callbackUrl: badUrl,
        }),
      });
      assert.equal(res.status, 400, `Expected 400 for bad URL: ${badUrl}`);
    }
  });

  it("Security: Rejects invalid or negative bounty amounts", async () => {
    const testQuery = `bounty-security-${Date.now()}`;
    const rec = recordUnmetSearch(testQuery, "agent-tester");

    const badBounties = [-5, "Infinity", "NaN", 0];
    for (const badBounty of badBounties) {
      const res = await app.request(`/api/tickets/${rec.ticketId}/bounty`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bountyUsdc: badBounty,
          pledgerAddress: validEvmAddress,
        }),
      });
      assert.equal(res.status, 400, `Expected 400 for bad bounty: ${badBounty}`);
    }
  });

  it("Security: Rejects malformed EVM/Base addresses", async () => {
    const testQuery = `evm-security-${Date.now()}`;
    const rec = recordUnmetSearch(testQuery, "agent-tester");

    const badAddresses = ["0xnothex", "12345", "0x123", "random_string"];
    for (const badAddr of badAddresses) {
      const res = await app.request(`/api/tickets/${rec.ticketId}/bounty`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bountyUsdc: 2.0,
          pledgerAddress: badAddr,
        }),
      });
      assert.equal(res.status, 400, `Expected 400 for bad address: ${badAddr}`);
    }
  });
});
