import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { initApp, app } from "../src/index.js";
import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";
import type { ToolStore } from "../src/db.js";
import type { Tool } from "../src/types.js";

describe("Inbound Ingestion & Autonomous Agent Workflow Loop", () => {
  let store: ToolStore;

  before(async () => {
    const initialized = await initApp();
    store = initialized.store;
    for (const tool of CANONICAL_AUS_TOOLS) {
      await store.upsert(tool as unknown as Tool);
    }
  });

  describe("Stage 1: LLM Discovery via llms.txt & Automated Syndication", () => {
    it("GET /llms.txt surfaces web page reading with on-chain Base USDC settlement", async () => {
      const res = await app.request("http://localhost/llms.txt");
      assert.equal(res.status, 200);
      assert.ok(res.headers.get("content-type")?.includes("text/markdown"));

      const text = await res.text();
      assert.ok(text.includes("net.2xcel.aus.browser-stealth"));
      assert.ok(text.includes("web page reading with on-chain settlement"));
      for (const claim of ["@aipages/worker", "Agent Forge", "0-Friction"]) assert.ok(!text.includes(claim), claim);
      assert.ok(text.includes("https://aipages.tech/tools/net.2xcel.aus.browser-stealth"));
      assert.ok(text.includes("Base USDC"));
      assert.ok(text.includes(".cursor/mcp.json"));
    });
  });

  describe("Stage 2: User Lands on Tool Landing Page (/tools/net.2xcel.aus.browser-stealth)", () => {
    it("renders tool detail page with app setup and an honest test console", async () => {
      const res = await app.request("http://localhost/tools/net.2xcel.aus.browser-stealth");
      assert.equal(res.status, 200);
      assert.ok(res.headers.get("content-type")?.includes("text/html"));

      const html = await res.text();
      // Setup pop-up with a copy button for each AI app
      assert.ok(html.includes("browser_stealth") || html.includes("browser-stealth"));
      assert.ok(html.includes("Add to your AI app"));
      assert.ok(html.includes("copyAgentModalSnippet('claude', this)"));
      assert.ok(html.includes("copyAgentModalSnippet('cursor', this)"));
      assert.ok(html.includes("copyAgentModalSnippet('cline', this)"));
      assert.ok(html.includes('id="cursor-modal"'));
      assert.ok(html.includes(".cursor/mcp.json"));
      assert.ok(html.includes("claude_desktop_config.json"));
      assert.ok(html.includes("cline_mcp_settings.json"));

      // Interactive Playground surfaced front-and-center
      assert.ok(html.includes('id="test-console"'));
      assert.ok(html.includes("Interactive Test Console"));
      // A paid tool must not promise a free run: the server answers 402 until it is paid
      assert.ok(html.includes("Send request"));
      assert.ok(html.includes("currentPlaygroundMode = 'production'"));
      assert.ok(!html.includes("0-Friction"));

      // Integration Tabs & Snippets for Cursor, Claude, and Cline
      assert.ok(html.includes('data-tab="cursor"'));
      assert.ok(html.includes('data-tab="claude"'));
      assert.ok(html.includes('data-tab="cline"'));
      assert.ok(html.includes('id="snippet-cursor"'));
      assert.ok(html.includes('id="snippet-claude"'));
      assert.ok(html.includes('id="snippet-cline"'));
      assert.ok(html.includes("@aipages/mcp@1.1.1"));
    });

    it("GET /tool/net.2xcel.aus.browser-stealth alias also serves full responsive page", async () => {
      const res = await app.request("http://localhost/tool/net.2xcel.aus.browser-stealth");
      assert.equal(res.status, 200);
      const html = await res.text();
      assert.ok(html.includes("Add to your AI app"));
      assert.ok(html.includes("Interactive Test Console"));
    });
  });

  describe("Stage 3: Interactive Playground 0-Friction Test Execution", () => {
    it("executes free lead-magnet tool with 0 friction via x-playground-test: true and blocks free bypass on paid tools", async () => {
      const freeRes = await app.request("http://localhost/tool/net.2xcel.aus.schema-sanitizer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-playground-test": "true",
          "x-agent-id": "browser-playground",
        },
        body: JSON.stringify({ data: { raw: "<b>Hello</b>" } }),
      });

      assert.equal(freeRes.status, 200);
      const freeData = await freeRes.json();
      assert.equal(freeData.status, "success");
      assert.equal(freeData.toolNamespace, "net.2xcel.aus.schema-sanitizer");
      assert.ok(freeData.result);
      assert.ok(freeData.fee.note.includes("Playground test execution"));

      // Paid tools must NOT be bypassed for free via x-playground-test: true
      const paidRes = await app.request("http://localhost/tool/net.2xcel.aus.browser-stealth", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-playground-test": "true",
          "x-agent-id": "browser-playground",
        },
        body: JSON.stringify({ url: "https://news.ycombinator.com" }),
      });
      assert.equal(paidRes.status, 402);
    });
  });

  describe("Stage 4: Production Base USDC Settlement Gate (x402)", () => {
    it("returns 402 Payment Required when executing in production mode without payment header", async () => {
      const payload = {
        url: "https://news.ycombinator.com",
        renderJs: true,
        extractMode: "markdown",
      };

      const res = await app.request("http://localhost/tool/net.2xcel.aus.browser-stealth", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-agent-id": "browser-agent",
        },
        body: JSON.stringify(payload),
      });

      assert.equal(res.status, 402);
      const body = await res.json();
      assert.equal(body.error, "Payment required");
      assert.ok(body.description.includes("USDC platform fee"));
      assert.ok(body.payment);
      assert.ok(
        body.payment.accepts[0].network.includes("8453") ||
        body.payment.accepts[0].network === "base",
        `Expected network to be Base (8453 / base), got ${body.payment.accepts[0].network}`
      );
      assert.ok(
        body.payment.accepts[0].asset === "USDC" ||
        body.payment.accepts[0].asset === "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
      );
    });
  });
});
