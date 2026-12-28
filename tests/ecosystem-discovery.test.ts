import test from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/index.js";
import { buildEcosystemPayloads } from "../scripts/sync-ecosystem-catalogs.js";

test("x402 Ecosystem Discovery & Facilitator Distribution Endpoints", async (t) => {
  await t.test("GET /.well-known/x402.json returns valid discovery manifest with Bazaar metadata", async () => {
    const res = await app.request("/.well-known/x402.json");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /application\/json/i);

    const json = await res.json();
    assert.equal(json.x402Version, 2);
    assert.equal(json.network, "base");
    assert.equal(json.chainId, 8453);
    assert.equal(json.currency, "USDC");
    assert.equal(json.token, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
    assert.ok(json.payTo);
    assert.ok(Array.isArray(json.facilitators));
    assert.ok(json.facilitators.length >= 1);
    assert.ok(Array.isArray(json.services));
    assert.ok(json.services.length > 0);

    // Verify first service has valid Bazaar extension block
    const svc = json.services[0];
    assert.ok(svc.name);
    assert.ok(svc.path);
    assert.ok(svc.pricing);
    assert.ok(svc.inputSchema);
    assert.ok(svc.extensions?.bazaar);
    assert.equal(svc.extensions.bazaar.discoverable, true);
    assert.ok(svc.extensions.bazaar.description);
    assert.ok(svc.extensions.bazaar.description.length <= 500);
    assert.ok(svc.extensions.bazaar.inputSchema);
    assert.ok(svc.extensions.bazaar.outputSchema);
  });

  await t.test("GET /x402.json alias returns identical discovery manifest", async () => {
    const res = await app.request("/x402.json");
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.x402Version, 2);
    assert.equal(json.network, "base");
  });

  await t.test("GET /.well-known/agent.json returns A2A protocol Agent Card", async () => {
    const res = await app.request("/.well-known/agent.json");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /application\/json/i);

    const card = await res.json();
    assert.equal(card.schemaVersion, "1.0.0");
    assert.equal(card.id, "net.2xcel.aipages");
    assert.equal(card.name, "AIPages Autonomous Tool Registry & Execution Gateway");
    assert.equal(card.capabilities.x402Settlement, true);
    assert.equal(card.capabilities.vectorSearch, true);
    assert.ok(Array.isArray(card.skills));

    const skillIds = card.skills.map((s: any) => s.id);
    assert.ok(skillIds.includes("search_agent_tools"));
    assert.ok(skillIds.includes("list_directory_tools"));
    assert.ok(skillIds.includes("register_agent_tool"));
    assert.ok(skillIds.includes("list_m2m_jobs"));

    assert.ok(card.endpoints.mcpManifest);
    assert.ok(card.endpoints.x402Manifest);
    assert.ok(card.endpoints.agentCard);
    assert.ok(card.securitySchemes.x402);
  });

  await t.test("GET /agent.json and GET /.well-known/agent-card.json aliases work", async () => {
    const res1 = await app.request("/agent.json");
    assert.equal(res1.status, 200);
    const card1 = await res1.json();
    assert.equal(card1.id, "net.2xcel.aipages");

    const res2 = await app.request("/.well-known/agent-card.json");
    assert.equal(res2.status, 200);
    const card2 = await res2.json();
    assert.equal(card2.id, "net.2xcel.aipages");
  });

  await t.test("GET /mcp.json exposes x402 discovery endpoints and Bazaar extensions", async () => {
    const res = await app.request("/mcp.json");
    assert.equal(res.status, 200);
    const mcp = await res.json();

    assert.ok(mcp.discoveryEndpoints.x402Manifest.includes(".well-known/x402.json"));
    assert.ok(mcp.discoveryEndpoints.agentCard.includes(".well-known/agent.json"));

    const catalogTools = mcp.tools.filter((t: any) => t.extensions?.bazaar);
    assert.ok(catalogTools.length > 0);
    const tool = catalogTools[0];
    assert.equal(tool.extensions.bazaar.discoverable, true);
    assert.ok(tool.extensions.bazaar.description.length <= 500);
  });

  await t.test("Ecosystem sync generator builds valid payloads for all target catalogs", () => {
    const payloads = buildEcosystemPayloads("https://aipages.tech");
    assert.ok(payloads.length >= 4);

    const targets = payloads.map((p) => p.target);
    assert.ok(targets.includes("x402scan"));
    assert.ok(targets.includes("Coinbase x402 Bazaar"));
    assert.ok(targets.some((t) => t.includes("Ontario Protocol")));
    assert.ok(targets.includes("x402 Daily Ecosystem"));

    const x402scanPayload = payloads.find((p) => p.target === "x402scan")!;
    assert.equal(x402scanPayload.payload.network, "base");
    assert.equal(x402scanPayload.payload.chainId, 8453);
    assert.ok(x402scanPayload.payload.endpoints.length > 0);
  });

  await t.test("GET /.well-known/agents.json returns multi-agent fleet manifest", async () => {
    const res = await app.request("/.well-known/agents.json");
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.schemaVersion, "1.0.0");
    assert.equal(json.name, "AIPages Agent Fleet");
    assert.ok(Array.isArray(json.agents));
    assert.ok(json.agents.length > 0);
    assert.ok(json.agents[0].id);
    assert.ok(json.agents[0].endpointUrl);
    assert.ok(json.agents[0].pricing);

    // Root alias /agents.json
    const aliasRes = await app.request("/agents.json");
    assert.equal(aliasRes.status, 200);
  });

  await t.test("GET /.well-known/agent-payment-policy.json returns autonomous procurement policy", async () => {
    const res = await app.request("/.well-known/agent-payment-policy.json");
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.schemaVersion, "2.0.0");
    assert.equal(json.currency, "USDC");
    assert.equal(json.tokenAddress, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
    assert.equal(json.freeTier.trialRequestsAllowed, 0, "the free trial is switched off");
    assert.equal(json.freeTier.sandboxTestHeader, "x-playground-test: true");

    // Ontario Protocol buyer guide alias
    const buyerRes = await app.request("/.well-known/agent-buyer.json");
    assert.equal(buyerRes.status, 200);
  });

  await t.test("POST /api/a2a handles JSON-RPC 2.0 A2A protocol commands", async () => {
    // 1. a2a.describe
    const descRes = await app.request("/api/a2a", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "1", method: "a2a.describe" }),
    });
    assert.equal(descRes.status, 200);
    const descJson = await descRes.json();
    assert.equal(descJson.jsonrpc, "2.0");
    assert.equal(descJson.id, "1");
    assert.equal(descJson.result.id, "net.2xcel.aipages");
    assert.ok(Array.isArray(descJson.result.supportedInterfaces));

    // 2. skills.list
    const skillsRes = await app.request("/api/a2a", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "2", method: "skills.list" }),
    });
    assert.equal(skillsRes.status, 200);
    const skillsJson = await skillsRes.json();
    assert.ok(Array.isArray(skillsJson.result.skills));

    // 3. tasks.send (search_agent_tools)
    const taskRes = await app.request("/api/a2a", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "3",
        method: "tasks.send",
        params: {
          skill: "search_agent_tools",
          input: { q: "sanitizer", limit: 3 },
        },
      }),
    });
    assert.equal(taskRes.status, 200);
    const taskJson = await taskRes.json();
    assert.equal(taskJson.jsonrpc, "2.0");
    assert.equal(taskJson.result.status, "COMPLETED");
    assert.ok(taskJson.result.output.matches.length > 0);

    // 4. tasks.send (list_directory_tools) leaves out switched-off tools
    const listRes = await app.request("/api/a2a", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "4", method: "tasks.send", params: { skill: "list_directory_tools" } }),
    });
    const names = (await listRes.json()).result.output.tools.map((t: any) => t.namespace);
    assert.ok(names.includes("net.2xcel.aus.json-repair"));
    assert.ok(!names.includes("net.2xcel.aus.rugcheck"));
  });
});
