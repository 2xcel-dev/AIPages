import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { app } from "../src/index.js";
import { renderDirectoryPage } from "../src/views/directoryPage.js";
import { renderToolPage } from "../src/views/toolPage.js";
import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";
import { DISCOVERED_GEMINI_TOOLS } from "../src/data/discoveredTools.js";
import type { Tool } from "../src/types.js";

describe("UI/UX Pro Max & 21st.dev MCP Redesign Verification Suite", () => {
  const everyTool = [
    ...(CANONICAL_AUS_TOOLS as unknown as Tool[]),
    ...(DISCOVERED_GEMINI_TOOLS as unknown as Tool[]),
  ];

  it("renders the home page: search, card drawer, payment steps, listing, questions, agent data", () => {
    const html = renderDirectoryPage(everyTool, everyTool.length, { baseUrl: "/" });
    assert.ok(html.includes("If the tool fails, your agent doesn't pay."));
    assert.ok(html.includes('id="drawer"'));
    assert.ok(html.includes('class="faq"'));
    assert.ok(html.includes('id="page-json"'));
    assert.ok(html.includes('id="aipages-agent-manifest"'));
  });

  it("never shows a tool that cannot run as payable", () => {
    const upgrading = CANONICAL_AUS_TOOLS.filter((t) => t.status === "inactive").length;
    const html = renderDirectoryPage(everyTool, everyTool.length, { baseUrl: "/tool" });
    assert.equal(html.match(/class="upgrade-band">Upgrading</g)?.length, upgrading);

    const off = everyTool.find((t) => t.namespace === "net.2xcel.aus.rugcheck")!;
    const page = renderToolPage(off);
    assert.ok(page.includes("We're upgrading this tool"));
    assert.ok(!page.includes('id="test-console"'));
    assert.ok(!page.includes("claude mcp add aipages -- npx"), "No install steps for a tool that is off");
    assert.ok(!page.includes('id="x402-specification"'), "No payment terms for a tool that is off");
  });

  it("serves the help pages and links the wallet guide", async () => {
    for (const [route, expected] of [
      ["/how-it-works", "Words you'll see"],
      ["/connect", "@aipages/mcp"],
      ["/faq", 'id="wallets"'],
      ["/faq", 'id="contact"'],
      ["/", 'href="mailto:'],
    ]) {
      const res = await app.request(route);
      assert.equal(res.status, 200, route);
      const html = await res.text();
      assert.ok(html.includes(expected), `Expected ${expected} on ${route}`);
      assert.ok(html.includes("application/ld+json"), route);
      assert.ok(!/yellow\s*pages/i.test(html), `${route} must not use another company's trademark`);
      assert.ok(!html.includes("@aipages/worker"), `${route} must not advertise an unpublished package`);
    }
  });

  it("serves authorized legal and developer pages (/privacy, /refund-policy, /terms, /submit)", async () => {
    const routes = [
      { path: "/privacy", expected: "Privacy Policy" },
      { path: "/refund-policy", expected: "USDC Refund Policy" },
      { path: "/terms", expected: "Terms of Service" },
      { path: "/submit", expected: "List your tool." },
    ];

    for (const r of routes) {
      const res = await app.request(r.path, { headers: { Accept: "text/html" } });
      assert.equal(res.status, 200, `Expected 200 on ${r.path}`);
      const html = await res.text();
      assert.ok(html.includes(r.expected), `Expected '${r.expected}' on ${r.path}`);
      assert.ok(html.includes("application/ld+json"), `Expected JSON-LD schema on ${r.path}`);
    }
  });

  it("serves Google Flow promotional carousel artwork from /assets/flow/:file", async () => {
    const res = await app.request("/assets/flow/flow-01-hero-marketplace.jpg");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/jpeg");
  });

  it("enforces zero em dashes in newly redesigned view templates", () => {
    const files = [
      "src/views/sharedLayout.ts",
      "src/views/directoryPage.ts",
      "src/views/capabilitiesPage.ts",
      "src/views/legalPages.ts",
      "src/views/infoPages.ts",
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      assert.ok(!content.includes("—") && !content.includes("&mdash;"), `Found forbidden em dash in ${rel}`);
    }
  });
});
