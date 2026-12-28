/** Every public listing must agree with the tool list on price and on which tools work. */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { app, syncCanonicalAusTools } from "../src/index.js";
import { InMemoryToolStore } from "../src/db.js";
import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";

const live = CANONICAL_AUS_TOOLS.filter((t) => t.status === "active");
const off = CANONICAL_AUS_TOOLS.filter((t) => t.status !== "active");
const paid = live.filter((t) => t.pricing!.model !== "free");
const units = (t: (typeof live)[number]) => String(Math.round(t.pricing!.costPerCall * 1e6));
const names = (list: { namespace: string }[]) => list.map((t) => t.namespace).sort();
const get = async (path: string) => (await app.request(path)).json() as Promise<any>;
const call = (namespace: string) =>
  app.request(`/api/invoke/${namespace}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-agent-id": namespace },
    body: "{}",
  });

describe("listing parity", () => {
  it("x402.json asks for the right amount, for working paid tools only", async () => {
    const { accepts, services } = await get("/.well-known/x402.json");
    const asked = Object.fromEntries(accepts.map((a: any) => [a.resource.split("/").pop(), a.amount]));
    assert.deepEqual(asked, Object.fromEntries(paid.map((t) => [t.namespace, units(t)])));
    assert.deepEqual(names(services), names(live));
  });

  it("agents.json lists working tools only, and its links open", async () => {
    const { agents } = await get("/.well-known/agents.json");
    assert.deepEqual(agents.map((a: any) => a.id).sort(), names(live));
    for (const a of agents) {
      assert.equal(a.pricing.costPerCall, live.find((t) => t.namespace === a.id)!.pricing!.costPerCall);
      assert.equal((await app.request(new URL(a.agentCardUrl).pathname)).status, 200, a.agentCardUrl);
    }
  });

  it("the npm gateway and README show the same prices, and the gateway leaves out switched-off tools", () => {
    const gateway = readFileSync("packages/mcp-gateway/bin/mcp-gateway.js", "utf8").split("\n");
    const readme = readFileSync("README.md", "utf8").split("\n");
    for (const t of live) {
      const price = t.pricing!.model === "free" ? "Free" : `$${t.pricing!.costPerCall.toFixed(2)} USDC`;
      assert.ok(gateway.some((l) => l.includes(`"${t.namespace}"`) && l.includes(price)), `gateway: ${t.namespace} ${price}`);
      assert.ok(readme.some((l) => l.startsWith(`| \`${t.namespace}\``) && l.includes(price)), `README: ${t.namespace} ${price}`);
    }
    for (const t of off) assert.ok(!gateway.some((l) => l.includes(t.namespace)), t.namespace);
  });

  it("each paid tool asks for its own price and describes the real response", async () => {
    for (const t of paid) {
      const res = await call(t.namespace);
      const body = (await res.json()) as any;
      assert.equal(res.status, 402, t.namespace);
      assert.equal(body.accepts[0].amount, units(t), t.namespace);
      assert.ok(body.extensions.bazaar.description.length <= 480);
      assert.ok(body.extensions.bazaar.outputSchema.properties.result, t.namespace);
    }
    for (const t of off) assert.equal((await call(t.namespace)).status, 503, t.namespace);
  });

  it("startup brings old saved listings up to date and switches off tools with no code", async () => {
    const store = new InMemoryToolStore();
    const [sandbox, first] = [off[0], live[0]];
    const saved = (t: object) => ({ ...t, embedding: [1], updatedAt: new Date() }) as any;
    for (const t of CANONICAL_AUS_TOOLS) await store.upsert(saved(t));
    const checked = new Date();
    await store.upsert(saved({ ...sandbox, status: "active" }));
    await store.upsert(saved({ ...first, schema: { type: "object" }, healthStatus: "active", lastChecked: checked }));
    await store.upsert(saved({ ...live[1], status: "rejected" }));
    await store.upsert(saved({ ...first, namespace: "net.2xcel.aus.settlement-audit" }));
    await store.upsert(saved({ ...first, namespace: "com.example.other", isFirstParty: false }));

    assert.equal(await syncCanonicalAusTools(store), 3);
    const at = async (ns: string) => (await store.getByNamespace(ns))!;
    assert.equal((await at(sandbox.namespace)).status, "inactive");
    assert.deepEqual((await at(first.namespace)).schema, first.schema);
    assert.equal((await at(first.namespace)).healthStatus, "active", "health results are kept");
    assert.equal((await at(live[1].namespace)).status, "rejected", "a hidden listing stays hidden");
    assert.equal((await at("net.2xcel.aus.settlement-audit")).status, "inactive");
    assert.equal((await at("com.example.other")).status, "active");
    assert.equal(await syncCanonicalAusTools(store), 0, "a second start changes nothing");
  });

  it("never asks for money for one of our tools that has no code", async () => {
    const path = "/api/invoke/net.2xcel.aus.settlement-audit";
    assert.equal((await call("net.2xcel.aus.settlement-audit")).status, 503);
    assert.equal((await app.request(path, { headers: { "x-agent-id": "a" } })).status, 503);
  });
});
