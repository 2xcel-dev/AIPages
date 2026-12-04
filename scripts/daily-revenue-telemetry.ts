/**
 * Daily Live Telemetry, Manifest Health, Base USDC Settlement & Draft Promoter
 *
 * Fetches real live production metrics from https://aipages.tech and live Base Mainnet RPC
 * (USDC balanceOf), verifies all pull-based discovery manifests return HTTP 200, writes real
 * telemetry_state.json (zero fake/placeholder numbers), stages UTM-tracked social drafts in
 * docs/daily-social-draft.md (draft_mode: true), and appends to publish_log.jsonl.
 *
 * Usage:
 *   npm run telemetry:daily
 */

import fs from "node:fs";
import path from "node:path";

export const DEFAULT_BASE_URL = process.env.AIPAGES_BASE_URL || "https://aipages.tech";
export const DEFAULT_WALLET =
  process.env.EVM_WALLET_ADDRESS || "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C";
export const BASE_RPC_URL = process.env.BASE_RPC_URL || "https://mainnet.base.org";
export const BASE_USDC_CONTRACT = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

export type SocialPlatform = "x" | "linkedin" | "instagram" | "youtube";

export interface ToolTelemetry {
  total: number;
  success: number;
  paymentRequired: number;
  error: number;
}

export interface OfferTelemetry {
  slug: string;
  name: string;
  namespace?: string;
  url: string;
  priceUsdc: number;
  clicks_7d: number;
  probes_402: number;
  conversions_7d: number;
  weight: number;
  angleId: string;
}

export interface ManifestCheckResult {
  path: string;
  status: number;
  ok: boolean;
  bytes: number;
  error?: string;
}

export interface BaseWalletSnapshot {
  chainId: 8453;
  wallet: string;
  usdcContract: string;
  blockNumber: number;
  usdcBalanceRaw: string;
  usdcBalanceFormatted: number;
}

export interface TelemetryState {
  updatedAtUtc: string;
  baseUrl: string;
  draftMode: boolean;
  manifestsHealthy: boolean;
  manifests: ManifestCheckResult[];
  analytics: {
    totalHits: number;
    humanHits: number;
    agentHits: number;
  };
  baseWallet: BaseWalletSnapshot;
  offers: OfferTelemetry[];
  top_performers: string[];
}

export function buildUtmUrl(
  destinationUrl: string,
  platform: SocialPlatform,
  campaign: string,
  content: string,
): string {
  const url = new URL(destinationUrl);
  url.searchParams.set("utm_source", platform);
  url.searchParams.set("utm_medium", "social");
  url.searchParams.set("utm_campaign", campaign);
  url.searchParams.set("utm_content", content);
  return url.toString();
}

export function parsePrometheusInvocations(metricsText: string): Record<string, ToolTelemetry> {
  const stats: Record<string, ToolTelemetry> = {};
  const lines = metricsText.split(/\r?\n/);
  const lineRe =
    /^aipages_tool_invocations_total\{([^}]+)\}\s+([0-9]+(?:\.[0-9]+)?)$/;

  for (const raw of lines) {
    const line = raw.trim();
    const match = lineRe.exec(line);
    if (!match) continue;

    const labelsRaw = match[1];
    const count = Number(match[2]);
    if (!Number.isFinite(count)) continue;

    const toolMatch = /tool="([^"]+)"/.exec(labelsRaw);
    const statusMatch = /status="([^"]+)"/.exec(labelsRaw);
    const tool = toolMatch?.[1];
    const status = statusMatch?.[1] || "unknown";
    if (!tool) continue;

    if (!stats[tool]) {
      stats[tool] = { total: 0, success: 0, paymentRequired: 0, error: 0 };
    }
    stats[tool].total += count;
    if (status === "success" || status === "ok") {
      stats[tool].success += count;
    } else if (status === "payment_required" || status === "402") {
      stats[tool].paymentRequired += count;
    } else {
      stats[tool].error += count;
    }
  }

  return stats;
}

export function computeOfferWeight(clicks: number, conversions: number, probes402: number): number {
  // Retire or lower weight on angles with >100 clicks and 0 checkouts
  if (clicks > 100 && conversions === 0) {
    return 0.4;
  }
  let weight = 1.0;
  if (conversions > 0) {
    weight += Math.min(2.0, conversions * 0.5);
  }
  if (probes402 > 0) {
    weight += Math.min(0.6, probes402 * 0.05);
  }
  if (clicks > 0) {
    weight += Math.min(0.4, clicks * 0.02);
  }
  return Number(weight.toFixed(2));
}

export async function fetchManifestChecks(baseUrl: string): Promise<ManifestCheckResult[]> {
  const base = baseUrl.replace(/\/+$/, "");
  const paths = [
    "/health",
    "/.well-known/x402.json",
    "/mcp.json",
    "/server.json",
    "/llms.txt",
    "/sitemap.xml",
  ];

  const results: ManifestCheckResult[] = [];
  for (const p of paths) {
    try {
      const res = await fetch(`${base}${p}`, {
        headers: { "User-Agent": "AIPages-Daily-Telemetry/1.0" },
        signal: AbortSignal.timeout(10000),
      });
      const text = await res.text();
      const bytes = Buffer.byteLength(text, "utf8");
      const sizeOk = p === "/.well-known/x402.json" ? bytes < 100_000 : bytes > 0;
      const ok = res.status === 200 && sizeOk;
      results.push({
        path: p,
        status: res.status,
        ok,
        bytes,
        ...(ok ? {} : { error: !sizeOk ? `Payload size ${bytes} exceeds limit` : `HTTP ${res.status}` }),
      });
    } catch (err: any) {
      results.push({
        path: p,
        status: 0,
        ok: false,
        bytes: 0,
        error: err?.message || "Network error",
      });
    }
  }
  return results;
}

export async function fetchBaseUsdcBalance(
  walletAddress: string,
  rpcUrl: string = BASE_RPC_URL,
): Promise<BaseWalletSnapshot> {
  const cleanAddr = walletAddress.toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{40}$/.test(cleanAddr)) {
    throw new Error(`Invalid EVM wallet address: ${walletAddress}`);
  }
  const balanceOfData = `0x70a08231${cleanAddr.padStart(64, "0")}`;

  const [blockRes, balRes] = await Promise.all([
    fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
      signal: AbortSignal.timeout(10000),
    }),
    fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "eth_call",
        params: [{ to: BASE_USDC_CONTRACT, data: balanceOfData }, "latest"],
      }),
      signal: AbortSignal.timeout(10000),
    }),
  ]);

  if (!blockRes.ok || !balRes.ok) {
    throw new Error(`Base RPC HTTP failure: block=${blockRes.status}, balance=${balRes.status}`);
  }

  const blockJson = (await blockRes.json()) as { result?: string; error?: { message: string } };
  const balJson = (await balRes.json()) as { result?: string; error?: { message: string } };

  if (blockJson.error || !blockJson.result) {
    throw new Error(`Base RPC eth_blockNumber error: ${blockJson.error?.message || "missing result"}`);
  }
  if (balJson.error || !balJson.result) {
    throw new Error(`Base RPC balanceOf error: ${balJson.error?.message || "missing result"}`);
  }

  const blockNumber = Number.parseInt(blockJson.result, 16);
  const rawBigInt = BigInt(balJson.result);
  const usdcBalanceFormatted = Number(rawBigInt) / 1_000_000;

  return {
    chainId: 8453,
    wallet: walletAddress,
    usdcContract: BASE_USDC_CONTRACT,
    blockNumber,
    usdcBalanceRaw: rawBigInt.toString(),
    usdcBalanceFormatted: Number(usdcBalanceFormatted.toFixed(6)),
  };
}

export function generateDailyDraftMarkdown(state: TelemetryState): {
  markdown: string;
  entries: Array<{
    platform: SocialPlatform;
    offer_slug: string;
    angle_id: string;
    destination_url: string;
  }>;
} {
  const sorted = [...state.offers].sort((a, b) => b.weight - a.weight);
  const primaryPaid = sorted.find((o) => o.priceUsdc > 0) || sorted[0];
  const primaryFree = sorted.find((o) => o.priceUsdc === 0 && o.url.includes("aipages.tech")) || sorted[0];

  const xUrl = buildUtmUrl(primaryPaid.url, "x", primaryPaid.slug, primaryPaid.angleId);
  const liUrl = buildUtmUrl(primaryFree.url, "linkedin", primaryFree.slug, primaryFree.angleId);

  const markdown = `# Daily AIPages social draft (${state.updatedAtUtc.slice(0, 10)})

Draft mode is enabled (\`draft_mode: true\`). Copy and post manually when ready.

- Live Base Mainnet block: \`${state.baseWallet.blockNumber}\`
- Wallet USDC balance (\`${state.baseWallet.wallet}\`): \`$${state.baseWallet.usdcBalanceFormatted.toFixed(2)} USDC\`
- Live analytics hits: \`${state.analytics.totalHits}\` (\`${state.analytics.humanHits}\` human, \`${state.analytics.agentHits}\` agent)
- Pull-based discovery manifests healthy: \`${state.manifestsHealthy ? "YES (6/6)" : "CHECK REQUIRED"}\`

## X draft (${primaryPaid.slug})

Paying for a monthly scraper subscription when your agent only hits protected pages a few times a week wastes budget.

\`${primaryPaid.name}\` runs on Base Mainnet via x402 at $${primaryPaid.priceUsdc.toFixed(2)} USDC per successful call, with no account or monthly plan required.

Inspect the live endpoint and 402 flow here:
${xUrl}

## LinkedIn draft (${primaryFree.slug})

Feeding raw HTML into an LLM burns context tokens on nav bars, footers, and inline scripts.

\`${primaryFree.name}\` on AIPages fetches public pages behind an SSRF guard, strips layout noise, and returns readable Markdown with an estimated token count. It is free to test in the browser playground or over HTTP, and works inside Cursor and Claude Desktop via \`npx -y @aipages/mcp@1.1.1\`.

Try it directly in your browser:
${liUrl}
`;

  return {
    markdown,
    entries: [
      {
        platform: "x",
        offer_slug: primaryPaid.slug,
        angle_id: primaryPaid.angleId,
        destination_url: xUrl,
      },
      {
        platform: "linkedin",
        offer_slug: primaryFree.slug,
        angle_id: primaryFree.angleId,
        destination_url: liUrl,
      },
    ],
  };
}

export async function runDailyTelemetry(opts: {
  baseUrl?: string;
  wallet?: string;
  outDir?: string;
} = {}): Promise<TelemetryState> {
  const baseUrl = (opts.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const wallet = opts.wallet || DEFAULT_WALLET;
  const outDir = opts.outDir || process.cwd();
  const nowIso = new Date().toISOString();

  const [manifests, metricsRes, analyticsRes, baseWallet] = await Promise.all([
    fetchManifestChecks(baseUrl),
    fetch(`${baseUrl}/metrics`, { signal: AbortSignal.timeout(10000) }),
    fetch(`${baseUrl}/api/analytics/stats`, { signal: AbortSignal.timeout(10000) }),
    fetchBaseUsdcBalance(wallet),
  ]);

  if (!metricsRes.ok) {
    throw new Error(`Failed to fetch ${baseUrl}/metrics: HTTP ${metricsRes.status}`);
  }
  if (!analyticsRes.ok) {
    throw new Error(`Failed to fetch ${baseUrl}/api/analytics/stats: HTTP ${analyticsRes.status}`);
  }

  const metricsText = await metricsRes.text();
  const analyticsJson = (await analyticsRes.json()) as {
    totalHits?: number;
    humanHits?: number;
    agentHits?: number;
    topPages?: Array<{ path: string; hits: number }>;
  };

  const invocations = parsePrometheusInvocations(metricsText);
  const pageHits = new Map<string, number>();
  for (const p of analyticsJson.topPages || []) {
    pageHits.set(p.path, p.hits);
  }

  const baseOffers: Array<Omit<OfferTelemetry, "clicks_7d" | "probes_402" | "conversions_7d" | "weight">> = [
    {
      slug: "web-to-markdown",
      name: "parse-markdown",
      namespace: "net.2xcel.aus.parse-markdown",
      url: `${baseUrl}/tool/parse-markdown`,
      priceUsdc: 0,
      angleId: "clean-markdown-context",
    },
    {
      slug: "browser-stealth",
      name: "browser-stealth",
      namespace: "net.2xcel.aus.browser-stealth",
      url: `${baseUrl}/tool/browser-stealth`,
      priceUsdc: 0.15,
      angleId: "pay-per-call-stealth",
    },
    {
      slug: "base-rugcheck",
      name: "rugcheck",
      namespace: "net.2xcel.aus.rugcheck",
      url: `${baseUrl}/tool/rugcheck`,
      priceUsdc: 0.25,
      angleId: "base-contract-audit",
    },
    {
      slug: "base-gas-optimizer",
      name: "gas-optimizer",
      namespace: "net.2xcel.aus.gas-optimizer",
      url: `${baseUrl}/tool/gas-optimizer`,
      priceUsdc: 0,
      angleId: "live-base-gas-oracle",
    },
    {
      slug: "smart-sites-5p",
      name: "2XceL Custom Smart Sites",
      url: "https://2xcel.net",
      priceUsdc: 0,
      angleId: "subsecond-web-crm",
    },
  ];

  const offers: OfferTelemetry[] = baseOffers.map((o) => {
    const inv = o.namespace ? invocations[o.namespace] : undefined;
    const clicks =
      (o.name ? pageHits.get(`/tool/${o.name}`) || 0 : 0) +
      (o.namespace ? pageHits.get(`/tool/${o.namespace}`) || 0 : 0);
    const probes402 = inv?.paymentRequired || 0;
    const conversions = o.priceUsdc > 0 ? inv?.success || 0 : 0;
    return {
      ...o,
      clicks_7d: clicks,
      probes_402: probes402,
      conversions_7d: conversions,
      weight: computeOfferWeight(clicks, conversions, probes402),
    };
  });

  const topPerformers = [...offers]
    .filter((o) => o.conversions_7d > 0 || o.probes_402 > 0 || o.clicks_7d > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((o) => `${o.slug} (clicks=${o.clicks_7d}, probes402=${o.probes_402}, paid=${o.conversions_7d})`);

  const manifestsHealthy = manifests.every((m) => m.ok);
  const state: TelemetryState = {
    updatedAtUtc: nowIso,
    baseUrl,
    draftMode: true,
    manifestsHealthy,
    manifests,
    analytics: {
      totalHits: analyticsJson.totalHits || 0,
      humanHits: analyticsJson.humanHits || 0,
      agentHits: analyticsJson.agentHits || 0,
    },
    baseWallet,
    offers,
    top_performers: topPerformers,
  };

  fs.writeFileSync(path.join(outDir, "telemetry_state.json"), JSON.stringify(state, null, 2) + "\n", "utf8");

  const { markdown, entries } = generateDailyDraftMarkdown(state);
  const docsDir = path.join(outDir, "docs");
  fs.mkdirSync(docsDir, { recursive: true });
  fs.writeFileSync(path.join(docsDir, "daily-social-draft.md"), markdown, "utf8");

  const logPath = path.join(outDir, "publish_log.jsonl");
  for (const e of entries) {
    fs.appendFileSync(
      logPath,
      JSON.stringify({
        timestamp: nowIso,
        platform: e.platform,
        offer_slug: e.offer_slug,
        angle_id: e.angle_id,
        destination_url: e.destination_url,
        draft_mode: true,
        status: "staged",
        usdc_balance_base: baseWallet.usdcBalanceFormatted,
      }) + "\n",
      "utf8",
    );
  }

  console.log(`=== AIPages Daily Live Telemetry (${nowIso}) ===`);
  console.log(`Base Mainnet Block: ${baseWallet.blockNumber} | USDC Balance: $${baseWallet.usdcBalanceFormatted.toFixed(6)}`);
  console.log(`Manifests Healthy: ${manifestsHealthy} (${manifests.filter((m) => m.ok).length}/${manifests.length})`);
  for (const m of manifests) {
    console.log(`  [${m.ok ? "PASS" : "FAIL"}] ${m.path} -> HTTP ${m.status} (${m.bytes} bytes)${m.error ? ` | ${m.error}` : ""}`);
  }
  console.log(`Analytics: totalHits=${state.analytics.totalHits}, humanHits=${state.analytics.humanHits}, agentHits=${state.analytics.agentHits}`);
  console.log(`Updated: telemetry_state.json, docs/daily-social-draft.md, publish_log.jsonl`);

  if (!manifestsHealthy) {
    process.exitCode = 1;
  }

  return state;
}

if (process.argv[1] && process.argv[1].endsWith("daily-revenue-telemetry.ts")) {
  runDailyTelemetry().catch((err) => {
    console.error(`[daily-telemetry] FATAL: ${err?.message || err}`);
    process.exitCode = 1;
  });
}
