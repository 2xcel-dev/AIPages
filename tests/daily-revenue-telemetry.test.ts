import test from "node:test";
import assert from "node:assert/strict";
import {
  buildUtmUrl,
  parsePrometheusInvocations,
  computeOfferWeight,
  generateDailyDraftMarkdown,
  type TelemetryState,
} from "../scripts/daily-revenue-telemetry.js";

test("Daily Revenue Telemetry & Draft Promoter", async (t) => {
  await t.test("buildUtmUrl attaches all required UTM parameters cleanly", () => {
    const out = buildUtmUrl(
      "https://aipages.tech/tool/browser-stealth",
      "x",
      "browser-stealth",
      "pay-per-call-stealth",
    );
    const parsed = new URL(out);
    assert.equal(parsed.origin, "https://aipages.tech");
    assert.equal(parsed.pathname, "/tool/browser-stealth");
    assert.equal(parsed.searchParams.get("utm_source"), "x");
    assert.equal(parsed.searchParams.get("utm_medium"), "social");
    assert.equal(parsed.searchParams.get("utm_campaign"), "browser-stealth");
    assert.equal(parsed.searchParams.get("utm_content"), "pay-per-call-stealth");
  });

  await t.test("parsePrometheusInvocations extracts real tool status counts", () => {
    const sample = [
      '# HELP aipages_tool_invocations_total Total tool invocations',
      'aipages_tool_invocations_total{tool="net.2xcel.aus.browser-stealth",status="payment_required"} 9',
      'aipages_tool_invocations_total{tool="net.2xcel.aus.browser-stealth",status="success"} 2',
      'aipages_tool_invocations_total{tool="net.2xcel.aus.rugcheck",status="payment_required"} 4',
    ].join("\n");

    const parsed = parsePrometheusInvocations(sample);
    assert.equal(parsed["net.2xcel.aus.browser-stealth"].paymentRequired, 9);
    assert.equal(parsed["net.2xcel.aus.browser-stealth"].success, 2);
    assert.equal(parsed["net.2xcel.aus.browser-stealth"].total, 11);
    assert.equal(parsed["net.2xcel.aus.rugcheck"].paymentRequired, 4);
  });

  await t.test("computeOfferWeight penalizes >100 clicks with 0 conversions and boosts paid conversions", () => {
    assert.equal(computeOfferWeight(120, 0, 5), 0.4);
    assert.ok(computeOfferWeight(10, 2, 3) > computeOfferWeight(10, 0, 3));
  });

  await t.test("generateDailyDraftMarkdown enforces zero em dashes, zero ///, and UTM links", () => {
    const mockState: TelemetryState = {
      updatedAtUtc: "2026-12-04T20:30:00.000Z",
      baseUrl: "https://aipages.tech",
      draftMode: true,
      manifestsHealthy: true,
      manifests: [],
      analytics: { totalHits: 20, humanHits: 20, agentHits: 0 },
      baseWallet: {
        chainId: 8453,
        wallet: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
        usdcContract: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        blockNumber: 65300000,
        usdcBalanceRaw: "150000",
        usdcBalanceFormatted: 0.15,
      },
      offers: [
        {
          slug: "browser-stealth",
          name: "browser-stealth",
          namespace: "net.2xcel.aus.browser-stealth",
          url: "https://aipages.tech/tool/browser-stealth",
          priceUsdc: 0.15,
          clicks_7d: 5,
          probes_402: 9,
          conversions_7d: 1,
          weight: 2.05,
          angleId: "pay-per-call-stealth",
        },
        {
          slug: "web-to-markdown",
          name: "parse-markdown",
          namespace: "net.2xcel.aus.parse-markdown",
          url: "https://aipages.tech/tool/parse-markdown",
          priceUsdc: 0,
          clicks_7d: 12,
          probes_402: 0,
          conversions_7d: 0,
          weight: 1.24,
          angleId: "clean-markdown-context",
        },
      ],
      top_performers: [],
    };

    const { markdown, entries } = generateDailyDraftMarkdown(mockState);
    assert.equal(entries.length, 2);
    assert.ok(!markdown.includes("—"), "Must not contain em dashes");
    assert.ok(!markdown.includes("–"), "Must not contain en dashes");
    assert.ok(!markdown.includes("///"), "Must not contain /// eyebrows");
    assert.ok(markdown.includes("utm_source=x"));
    assert.ok(markdown.includes("utm_source=linkedin"));
    assert.ok(!markdown.includes("aus.2xcel.net"), "Must not contain dead aus.2xcel.net host");
  });
});
