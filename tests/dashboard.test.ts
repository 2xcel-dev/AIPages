import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/index.js";
import { renderDashboardPage } from "../src/views/dashboardPage.js";
import { aggregateBackendStats, NOTION_CONFIG } from "../src/operations.js";
import { generateSitemapXml } from "../src/views/sitemap.js";

describe("AIPages Real-Time Operations Dashboard (/dashboard)", () => {
  it("renders dashboard page with HTTP 200 and text/html", async () => {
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
    assert.match(html, /Open Notion Hub/);
    assert.ok(html.includes(NOTION_CONFIG.hubPageUrl));
  });

  it("strictly contains zero raw emojis in the rendered HTML output", () => {
    const html = renderDashboardPage();
    const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
    const hasEmoji = emojiRegex.test(html);
    assert.equal(hasEmoji, false, "Dashboard HTML must not contain raw emojis");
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

  it("includes /dashboard in the public XML sitemap", () => {
    const sitemap = generateSitemapXml([]);
    assert.ok(sitemap.includes("https://aipages.tech/dashboard"));
  });
});
