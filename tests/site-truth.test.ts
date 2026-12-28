import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { app } from "../src/index.js";
import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";

const get = async (path: string, accept = "text/html") =>
  (await app.request(path, { headers: { Accept: accept } })).text();

describe("The site only says things that are true", () => {
  it("does not deny analytics on pages that load it", async () => {
    const html = await get("/privacy");
    assert.ok(html.includes("googletagmanager.com"));
    assert.ok(html.includes("We use Google Analytics"));
    assert.ok(!/no third-party|zero disk|GDPR|pii_redactor/i.test(html));
  });

  it("does not promise automatic refunds, which do not exist", async () => {
    const html = await get("/refund-policy");
    assert.ok(!/automated/i.test(html));
    assert.ok(html.includes("contact@2xcel.net"));
  });

  it("counts only the tools that are switched on", async () => {
    const on = CANONICAL_AUS_TOOLS.filter((t) => t.status === "active").length;
    assert.ok(on < CANONICAL_AUS_TOOLS.length);
    const html = await get("/dashboard");
    assert.ok(html.includes(`${on} of ${CANONICAL_AUS_TOOLS.length}`));
    assert.ok(!/SLA|uptime/.test(html));
  });

  it("states the call limit the gateway really applies", async () => {
    const call = () =>
      app.request("/tool/net.2xcel.aus.schema-sanitizer", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-agent-id": "truth-limit" },
        body: JSON.stringify({ data: { a: "b" } }),
      });
    const codes: number[] = [];
    for (let i = 0; i < 61; i++) codes.push((await call()).status);
    assert.deepEqual([codes[59], codes[60]], [200, 429]);
    const rules = JSON.parse(await get("/agent-permissions.json", "application/json"));
    assert.match(rules.rateLimits["/api/invoke/:namespace"], /^60 requests/);
  });

  it("lists only a real MCP server in mcp.json", async () => {
    const manifest = JSON.parse(await get("/mcp.json", "application/json"));
    const urls = Object.values(manifest.mcpServers).map((s: any) => s.url);
    assert.deepEqual(urls, ["https://aipages.tech/mcp"]);
  });

  it("never offers a free test of a paid tool, or a way to pay for one being upgraded", async () => {
    const paid = await get("/tool/net.2xcel.aus.json-repair.md", "*/*");
    assert.ok(paid.includes("no free test") && !paid.includes("x-playground-test"));
    const upgrading = await get("/tool/net.2xcel.aus.rugcheck.md", "*/*");
    assert.ok(upgrading.includes("switched off") && !upgrading.includes("x-payment-receipt:"));
  });
});
