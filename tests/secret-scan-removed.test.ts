/** secret-scan is gone: buyers must not be able to find it, pay for it, or send it their keys. */
import test from "node:test";
import assert from "node:assert/strict";
import { app, syncCanonicalAusTools } from "../src/index.js";
import { InMemoryToolStore } from "../src/db.js";
import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";

const NS = "net.2xcel.aus.secret-scan";

test("secret-scan never asks for or takes a payment, at any of its addresses", async () => {
  const paths = [`/tool/${NS}`, "/tool/secret-scan", "/tool/secret_scan", `/tools/${NS}`, `/api/invoke/${NS}`];
  const payments: Record<string, string>[] = [
    {},
    { "payment-signature": "e30=" },
    { "x-payment": "e30=" },
    { "x-payment-receipt": `0x${"a".repeat(64)}` },
    { "x-playground-test": "true" },
  ];
  for (const path of paths) {
    for (const payment of payments) {
      const res = await app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json", "x-agent-id": "removed-check", ...payment },
        body: JSON.stringify({ content: "hello" }),
      });
      const label = `${path} ${Object.keys(payment)}`;
      assert.ok([404, 503].includes(res.status), `${label}: ${res.status}`);
      assert.equal(res.headers.get("PAYMENT-REQUIRED"), null, label);
      assert.equal(res.headers.get("PAYMENT-RESPONSE"), null, label);
    }
  }
});

test("secret-scan is listed nowhere", async () => {
  const pages = [
    "/", "/tools", "/directory", "/playground", "/capabilities", "/sitemap.xml", "/llms.txt", "/llms-full.txt",
    "/mcp.json", "/openapi.json", "/api/openapi.json", "/api/tools?limit=100", "/api/tools?status=rejected",
    "/search?q=find+leaked+api+keys", "/.well-known/x402.json", "/.well-known/agent.json", "/.well-known/agents.json",
    "/.well-known/mcp.json", "/.well-known/api-catalog", `/tool/${NS}`,
  ];
  for (const page of pages) {
    const res = await app.request(page);
    const text = await res.text();
    if (page.startsWith("/tool/")) assert.equal(res.status, 404, page);
    else assert.doesNotMatch(text, /secret[-_]scan\b/i, page);
  }
});

test("a restart hides the copy that is already saved as on sale", async () => {
  const store = new InMemoryToolStore();
  const raw = CANONICAL_AUS_TOOLS.find((t) => t.namespace === NS)!;
  await store.upsert({ ...raw, status: "active", embedding: [1], updatedAt: new Date() } as any);
  await syncCanonicalAusTools(store);
  assert.equal((await store.getByNamespace(NS))!.status, "rejected");
  assert.ok(!(await store.list()).some((t) => t.namespace === NS));
});
