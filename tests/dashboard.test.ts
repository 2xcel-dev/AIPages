import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/index.js";
import { renderDashboardPage } from "../src/views/dashboardPage.js";
import { renderSharedNavbar } from "../src/views/sharedLayout.js";
import { aggregateBackendStats, NOTION_CONFIG } from "../src/operations.js";
import { generateSitemapXml } from "../src/views/sitemap.js";

import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";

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
    assert.match(html, /Our Tools Switched On/);

    // Verify privacy protection on public view
    assert.equal(html.includes("Open Notion Hub"), false, "Public view must not show Open Notion Hub button");
    assert.equal(html.includes(NOTION_CONFIG.hubPageUrl), false, "Public view must not expose private Notion hub URL");
    assert.equal(html.includes("Christian"), false, "Public view must not expose personal name");
  });

  it("blocks ?admin=true and ?key=notion bypasses and unlocks Notion Hub only with valid ADMIN_KEY", async () => {
    const prevKey = process.env.ADMIN_KEY;
    process.env.ADMIN_KEY = "test-dashboard-secret-key";
    try {
      const resBypass1 = await app.request("/dashboard?admin=true");
      assert.equal(resBypass1.status, 200);
      const htmlBypass1 = await resBypass1.text();
      assert.equal(htmlBypass1.includes("Open Notion Hub"), false, "?admin=true must not bypass ADMIN_KEY");
      assert.equal(htmlBypass1.includes(NOTION_CONFIG.hubPageUrl), false);

      const resBypass2 = await app.request("/dashboard?key=notion");
      assert.equal(resBypass2.status, 200);
      const htmlBypass2 = await resBypass2.text();
      assert.equal(htmlBypass2.includes("Open Notion Hub"), false, "?key=notion must not bypass ADMIN_KEY");

      const resValid = await app.request("/dashboard?key=test-dashboard-secret-key");
      assert.equal(resValid.status, 200);
      const htmlValid = await resValid.text();
      assert.match(htmlValid, /Open Notion Hub/);
      assert.ok(htmlValid.includes(NOTION_CONFIG.hubPageUrl));
      assert.equal(htmlValid.includes("Christian"), false, "Must use generalized Operations Workspace instead of personal name");
    } finally {
      if (prevKey === undefined) delete process.env.ADMIN_KEY;
      else process.env.ADMIN_KEY = prevKey;
    }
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
    assert.equal(stats.upgradingFleetCount, CANONICAL_AUS_TOOLS.filter((t) => t.status === "inactive").length);
    assert.equal(stats.activeFleetCount, CANONICAL_AUS_TOOLS.filter((t) => t.status === "active").length);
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
