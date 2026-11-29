import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/index.js";
import { renderDashboardPage } from "../src/views/dashboardPage.js";
import { renderSharedNavbar } from "../src/views/sharedLayout.js";
import { aggregateBackendStats, NOTION_CONFIG } from "../src/operations.js";
import { generateSitemapXml } from "../src/views/sitemap.js";

describe("AIPages Real-Time Operations Dashboard (/dashboard)", () => {
  it("renders public dashboard page without exposing private Notion links or personal names", async () => {
    const res = await app.request("/dashboard");
    assert.equal(res.status, 200);
    const contentType = res.headers.get("content-type") || "";
    assert.match(contentType, /text\/html/);

    const html = await res.text();
    assert.match(html, /Operations Dashboard/);
    assert.match(html, /Total Telemetry Events/);
    assert.match(html, /Inbound Agent Queries/);
    assert.match(html, /Unmet Capability Demand/);
    assert.match(html, /First-Party Fleet Health/);

    // Verify privacy protection on public view
    assert.equal(html.includes("Open Notion Hub"), false, "Public view must not show Open Notion Hub button");
    assert.equal(html.includes(NOTION_CONFIG.hubPageUrl), false, "Public view must not expose private Notion hub URL");
    assert.equal(html.includes("Christian"), false, "Public view must not expose personal name");
  });

  it("renders Notion Hub integration when admin key or parameter is supplied", async () => {
    const res = await app.request("/dashboard?admin=true");
    assert.equal(res.status, 200);

    const html = await res.text();
    assert.match(html, /Open Notion Hub/);
    assert.ok(html.includes(NOTION_CONFIG.hubPageUrl));
    assert.equal(html.includes("Christian"), false, "Must use generalized Operations Workspace instead of personal name");
  });

  it("strictly contains zero raw emojis in the rendered HTML output", () => {
    const htmlPublic = renderDashboardPage();
    const htmlAdmin = renderDashboardPage(undefined, { showNotionHub: true });
    const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
    assert.equal(emojiRegex.test(htmlPublic), false, "Public dashboard HTML must not contain raw emojis");
    assert.equal(emojiRegex.test(htmlAdmin), false, "Admin dashboard HTML must not contain raw emojis");
  });

  it("aggregates backend statistics accurately", () => {
    const stats = aggregateBackendStats();
    assert.ok(typeof stats.totalEvents === "number");
    assert.ok(typeof stats.agentEvents === "number");
    assert.ok(typeof stats.humanEvents === "number");
    assert.ok(typeof stats.unmetDemandCount === "number");
    assert.ok(typeof stats.totalBountiesUsdc === "number");
    assert.equal(stats.activeFleetCount, 18);
    assert.ok(Array.isArray(stats.topDemandQueries));
    assert.ok(Array.isArray(stats.recentAgentEvents));
  });

  it("excludes /dashboard from the public navbar and XML sitemap", () => {
    const navbar = renderSharedNavbar("directory");
    assert.equal(navbar.includes('href="/dashboard"'), false, "Public navbar must not contain dashboard link");

    const sitemap = generateSitemapXml([]);
    assert.equal(sitemap.includes("https://aipages.tech/dashboard"), false, "Public sitemap must exclude private operations dashboard");
  });
});
