import type { Tool } from "../types.js";
import { escapeHtml } from "./utils.js";
import { renderWebMcpRuntimeScript } from "./agentDiscovery.js";
import {
  SHARED_DESIGN_SYSTEM_CSS,
  renderPageJson,
  renderSharedNavbar,
  renderSharedFooter,
  renderGoogleAnalyticsHead,
} from "./sharedLayout.js";
import {
  isFree,
  priceLabel,
  sortForShow,
  toolJob,
  isUpgrading,
  toolStanding,
  toolSummary,
  toolTitle,
} from "./toolCopy.js";
import { HOME_QUESTIONS, questionsJsonLd, renderQuestions } from "./infoPages.js";

import {
  CORE_AUS_NAMES,
  classifyToolGroup,
  renderCategoryGlyphSvg,
  deriveToolUseCase,
  renderToolCard,
} from "./components/toolCard.js";
import {
  type DirectoryFilterParams,
  buildFilterUrl,
} from "./components/filterBar.js";

export {
  CORE_AUS_NAMES,
  classifyToolGroup,
  renderCategoryGlyphSvg,
  deriveToolUseCase,
  renderToolCard,
  type DirectoryFilterParams,
  buildFilterUrl,
};

export function renderDirectoryPage(
  tools: Tool[],
  totalCount: number,
  filters: DirectoryFilterParams = {},
): string {
  const baseUrl = filters.baseUrl || "/tool";
  const searchQuery = escapeHtml(filters.search ?? "");
  const activeReliability = filters.reliability ?? "all";
  const activeCapability = filters.capability ?? "all";
  const availableCapabilities = filters.availableCapabilities ?? [];
  const activeConn = filters.connectionType ?? "all";
  const activePricing = filters.pricingModel ?? "all";

  const hasActiveFilters = Boolean(
    (filters.search && filters.search.trim()) ||
      (activeCapability && activeCapability !== "all") ||
      (activeReliability && activeReliability !== "all") ||
      (activeConn && activeConn !== "all") ||
      (activePricing && activePricing !== "all"),
  );

  const isHome = baseUrl === "/" && !hasActiveFilters;
  const ours = sortForShow(tools.filter((t) => toolStanding(t) === "ours"));
  const byTitle = (list: Tool[]) =>
    [...list].sort((a, b) => toolTitle(a).localeCompare(toolTitle(b)));
  const rows = (list: Tool[]) =>
    `<div class="cards-grid">${byTitle(list).map((t) => renderToolCard(t, baseUrl, activeCapability)).join("")}</div>`;
  const others = tools.filter((t) => toolStanding(t) === "other");
  const upgrading = tools.filter(isUpgrading);
  const notReady = tools.filter((t) => toolStanding(t) === "not-ready" && !isUpgrading(t));

  const listingHtml =
    tools.length > 0
      ? `${ours.length ? rows(ours) : ""}${
          upgrading.length
            ? `<h2 class="group">Being upgraded</h2><p class="lead">We're rebuilding these to give better results. They can't be used or paid for until they're back.</p>${rows(upgrading)}`
            : ""
        }${
          others.length
            ? `<h2 class="group">Listed by others</h2><p class="lead">Other people run these. We haven't tested them.</p>${rows(others)}`
            : ""
        }${
          notReady.length
            ? `<h2 class="group">Not ready yet</h2><p class="lead">We're still working on these, so they can't be used or paid for.</p>${rows(notReady)}`
            : ""
        }`
      : `<div class="empty-state">
        <h3>No tools matched your criteria</h3>
        <p>${
          filters.capability && filters.capability !== "all"
            ? `No tools found with capability &ldquo;${escapeHtml(filters.capability)}&rdquo;${filters.search ? ` and query &ldquo;${searchQuery}&rdquo;` : ""}.`
            : filters.search
              ? `No tools found matching &ldquo;${searchQuery}&rdquo;. Try another word.`
              : "Try clearing the filters."
        }</p>
        <div class="acts"><a href="${baseUrl}" class="btn">View All Tools</a>${
          filters.capability && filters.capability !== "all"
            ? `<a href="${buildFilterUrl(baseUrl, { q: filters.search, reliability: activeReliability, capability: "all" })}" class="btn alt">Clear Capability Filter</a>`
            : ""
        }</div>
      </div>`;

  const link = (change: Record<string, string>) =>
    escapeHtml(
      buildFilterUrl(baseUrl, {
        q: filters.search,
        reliability: activeReliability,
        connectionType: activeConn,
        pricingModel: activePricing,
        capability: activeCapability,
        ...change,
      }),
    );
  const hidden = (name: string, value: string, about: string) =>
    value !== "all"
      ? `<input type="hidden" name="${name}" value="${escapeHtml(value)}" toolparamdescription="${about}" />`
      : "";
  const searchForm = `<form class="search" role="search" method="GET" action="${baseUrl === "/" ? "/tool" : baseUrl}" toolname="search_agent_tools" tooldescription="Search the AIPages directory of autonomous agent tools by keyword, capability, or natural language intent." data-mcp-action="search-tools" onsubmit="window.trackAipagesEvent&&this.q.value&&window.trackAipagesEvent('directory_search',{search_term:this.q.value})">
          ${hidden("capability", activeCapability, "Functional capability tag filter")}${hidden("reliability", activeReliability, "Endpoint reliability filter (all, high, degraded, failing, unchecked)")}
          <label for="directory-search-input" class="sr-only">Search tools</label>
          <input type="search" id="directory-search-input" name="q" value="${searchQuery}" placeholder="What does your agent need to do?" autocomplete="off" toolparamdescription="Natural language search term, tool name, or namespace">
          <button class="btn">Search</button>
        </form>`;

  const jobs = [...new Set(ours.map(toolJob).filter(Boolean))];
  const jobChips =
    ours.length > 1
      ? `<div class="chips" role="group" aria-label="Show">${["All", "Free", ...jobs]
          .map((j) => `<button type="button" class="chip" data-pick="${j}" aria-pressed="${j === "All"}">${j}</button>`)
          .join("")}</div>`
      : "";

  const MAX_CAPS = 24;
  const moreFilters = `<details class="more-filters"${hasActiveFilters && !filters.search ? " open" : ""}><summary>More filters</summary>
          <div class="filter-pills-row"><span class="filter-label">Last check:</span>${[
            ["all", "All"],
            ["high", "Operational"],
            ["degraded", "Degraded"],
            ["failing", "Failing"],
            ["unchecked", "Unchecked"],
          ]
            .map(
              ([value, label]) =>
                `<a href="${link({ reliability: value })}" class="chip${activeReliability === value ? " active" : ""}">${label}</a>`,
            )
            .join("")}</div>
          ${
            availableCapabilities.length
              ? `<div class="filter-pills-row capability-pills-row"><span class="filter-label">Capability:</span><a href="${link({ capability: "all" })}" class="chip${activeCapability === "all" ? " active" : ""}" data-capability="all">All</a>${[
                  ...new Set([
                    ...(activeCapability !== "all" ? [activeCapability] : []),
                    ...availableCapabilities.slice(0, MAX_CAPS),
                  ]),
                ]
                  .map((cap) => {
                    const on = cap.toLowerCase() === activeCapability.toLowerCase();
                    return `<a href="${link({ capability: on ? "all" : cap })}" class="chip${on ? " active" : ""}" data-capability="${escapeHtml(cap)}">${on ? "✕ " : ""}${escapeHtml(cap)}</a>`;
                  })
                  .join("")}${
                  availableCapabilities.length > MAX_CAPS
                    ? `<a href="/capabilities" class="chip">+${availableCapabilities.length - MAX_CAPS} more &rarr;</a>`
                    : ""
                }</div>`
              : ""
          }
        </details>`;

  const tag = (text: string, clear: Record<string, string>) =>
    ` <span class="active-filter-tag">${escapeHtml(text)} <a href="${link(clear)}" aria-label="Clear ${escapeHtml(text)}">✕</a></span>`;
  const resultsBar = `<div class="results-bar"><span>Showing <strong>${tools.length}</strong> of <strong>${totalCount}</strong>${
    filters.search ? ` for &ldquo;${searchQuery}&rdquo;` : ""
  }${activeCapability !== "all" ? ` with capability${tag(activeCapability, { capability: "all" })}` : ""}${
    activeReliability !== "all" ? ` last checked as${tag(activeReliability, { reliability: "all" })}` : ""
  }</span>${activeCapability !== "all" ? `<a href="${link({ capability: "all" })}">Clear Capability Filter</a>` : ""}${
    hasActiveFilters ? `<a href="${baseUrl}">Clear everything</a>` : ""
  }</div>`;

  // Schema.org JSON-LD WebSite + DataCatalog + FAQPage for SEO and GEO
  const directoryJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": "https://aipages.tech/#website",
        name: "AIPages - Autonomous Agent Tool Registry",
        url: "https://aipages.tech",
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: "https://aipages.tech/tool?q={search_term_string}",
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "DataCatalog",
        "@id": "https://aipages.tech/#catalog",
        name: "AIPages Autonomous Agent Tool Registry",
        url: "https://aipages.tech",
        description:
          "The API marketplace and cross-protocol discovery registry built for autonomous AI agents and human developers with instant HTTP 402 USDC micro-payments on Base Mainnet.",
        numberOfItems: totalCount,
      },
      ...(isHome ? [questionsJsonLd(HOME_QUESTIONS)] : []),
      {
        "@type": "Organization",
        "@id": "https://aipages.tech/#organization",
        name: "AIPages",
        url: "https://aipages.tech",
        logo: "https://aipages.tech/assets/brand/aipages-favicon.png",
        sameAs: [
          "https://github.com/2xcel-dev/AIPages"
        ]
      },
    ],
  };

  // Machine-native application/agent+json manifest embedded in head
  const agentManifest = {
    protocol: "aipages-agent-manifest-v1",
    registry: "https://aipages.tech",
    settlement: {
      network: "Base Mainnet (EIP-155: 8453)",
      currency: "USDC",
      protocol: "HTTP 402 Payment Required",
      header: "x-payment-receipt",
      payOnSuccessOnly: true,
    },
    endpoints: {
      semanticSearch: "/search?q={intent}&limit=10",
      toolsCatalog: "/api/tools?limit=100",
      syndicationFeed: "/api/feed.json",
      llmsTxt: "/llms.txt",
      llmsFullTxt: "/llms-full.txt",
      mcpManifest: "/mcp.json",
      mcpActions: "/mcp-actions.json",
      agentPermissions: "/agent-permissions.json",
      openApiSpec: "/api/openapi.json",
      invokeGateway: "/api/invoke/{namespace}",
    },
    toolCount: totalCount,
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>AIPages Tool Directory - Autonomous Agent Tool Registry</title>
  <meta name="description" content="The API marketplace and cross-protocol discovery registry built for AI agents and developers. Search verified JSON Schemas for free and settle micro-payments in USDC on Base Mainnet.">
  <meta name="google-site-verification" content="${escapeHtml(process.env.GOOGLE_SITE_VERIFICATION || "Wp4Wcnw85cBle8X-D5QpKSa1-NvJB44t1bdeXNMDA3E")}">
  <meta property="og:site_name" content="AIPages">
  <meta property="og:type" content="website">
  <meta property="og:title" content="AIPages Tool Directory - Autonomous Agent Tool Registry">
  <meta property="og:description" content="The API marketplace and cross-protocol discovery registry built for AI agents and developers. Search verified JSON Schemas for free and settle micro-payments in USDC on Base Mainnet.">
  <meta property="og:url" content="https://aipages.tech${baseUrl === '/' ? '/' : '/tool'}">
  <meta property="og:image" content="https://aipages.tech/assets/flow/flow-01-hero-marketplace.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="AIPages Tool Directory - Autonomous Agent Tool Registry">
  <meta name="twitter:description" content="The API marketplace and cross-protocol discovery registry built for AI agents and developers. Search verified JSON Schemas for free and settle micro-payments in USDC on Base Mainnet.">
  <meta name="twitter:image" content="https://aipages.tech/assets/flow/flow-01-hero-marketplace.jpg">
  <link rel="canonical" href="${baseUrl === '/' ? 'https://aipages.tech/' : 'https://aipages.tech/tool'}">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml">
  <link rel="alternate" type="text/markdown" title="LLM Discovery Summary" href="/llms.txt">
  <link rel="alternate" type="text/markdown" title="Full Agent Schema Reference" href="/llms-full.txt">
  <script type="application/ld+json">${JSON.stringify(directoryJsonLd).replace(/</g, "\\u003c")}</script>
  <script id="aipages-agent-manifest" type="application/agent+json">${JSON.stringify(agentManifest).replace(/</g, "\\u003c")}</script>
  <style>
    ${SHARED_DESIGN_SYSTEM_CSS}
    .cards-grid{column-gap:72px;columns:2 480px;margin-top:28px}
    .item{position:relative}
    .item .top{line-height:1.35}
    .item.upgrading{overflow:hidden;border:2px solid var(--amber);border-radius:16px;padding:20px 24px;margin:0 0 20px}
    .item .upgrade-band{max-width:none;margin:16px -40px;padding:7px 0;background:var(--amber);color:var(--ink);font-weight:800;font-size:20px;letter-spacing:.12em;text-transform:uppercase;text-align:center;transform:rotate(-1.5deg)}
    .item .top a::after{content:"";position:absolute;inset:0}
    .item .top>span:last-child{white-space:nowrap}
    .card-caps-row{position:relative;z-index:1;width:fit-content;max-width:100%;display:flex;flex-wrap:wrap;gap:2px 14px;margin-top:6px;font-size:14px;color:var(--muted)}
    .card-cap-pill:hover,.card-cap-selected{color:var(--amber);text-decoration:underline;text-underline-offset:4px}
    .reliability-badge::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;border:1.5px solid var(--muted)}
    .badge-high::before{background:var(--healthy);border-color:var(--healthy)}
    .badge-degraded::before{background:var(--degraded);border-color:var(--degraded)}
    .badge-failing::before{background:var(--failing);border-color:var(--failing)}
    .item .card-failure-reason{color:var(--failing)}
    .group{font-size:clamp(30px,3.4vw,52px);margin-top:72px}
    .page .group+.lead{margin:14px 0 0}
    .home-list{padding-bottom:clamp(80px,12vh,140px)}
    .home-list .btn{margin-top:32px}
    .home-faq{padding-top:clamp(80px,12vh,140px)}
    .home-faq .btn{margin-top:32px}
    .filter-pills-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:18px}
    .filter-label{width:100%;font-weight:600}
    .more-filters summary{cursor:pointer;font-weight:600;color:var(--muted)}
    .chip.active{background:var(--amber);border-color:var(--amber);color:var(--ink);font-weight:600}
    .results-bar{display:flex;flex-wrap:wrap;gap:10px 20px;align-items:center;color:var(--muted)}
    .results-bar strong{color:var(--paper)}
    .results-bar a{color:var(--paper);text-decoration:underline;text-underline-offset:4px}
    .empty-state{padding:24px 0 40px}
    .empty-state h3{font-size:clamp(30px,3.4vw,52px);margin-bottom:16px}
    .empty-state .acts{margin-top:28px}
    [data-job][hidden]{display:none}
  </style>
</head>
<body>
  ${renderSharedNavbar(isHome ? "home" : "directory")}

  <main>
    ${isHome ? renderHome(ours, totalCount, searchForm, rows) : `<div class="wrap page">
      <h1>Directory</h1>
      <p class="lead">${
        hasActiveFilters
          ? "Tools that match your search."
          : `${ours.length} working ${ours.length === 1 ? "tool" : "tools"}, ${ours.filter(isFree).length} of them free. Pay per use, only when it works.`
      }</p>
      <div class="bar">
        ${searchForm}
        ${jobChips}
        ${moreFilters}
        ${resultsBar}
      </div>
      <h2 class="sr-only">Registered Autonomous Agent Tools</h2>
      <div id="listing" aria-live="polite">${listingHtml}</div>
      <p class="empty" id="none" hidden>Nothing here in that group.</p>
    </div>`}
  </main>

  ${renderPageJson({
    name: "AIPages",
    search: "https://aipages.tech/search?q={query}",
    tools: ours.map((t) => ({
      name: t.name,
      endpoint: `https://aipages.tech/tool/${t.namespace}`,
      price_usdc: (t.pricing?.costPerCall ?? 0).toFixed(2),
    })),
  })}
  ${renderSharedFooter()}
  <script>${isHome ? DRAWER_SCRIPT : CHIP_SCRIPT}</script>
  ${renderWebMcpRuntimeScript({ pageType: "directory" })}
</body>
</html>`;
}

/** The home page: search, the drawer of cards, how paying works, the list, and the two ways in. */
function renderHome(ours: Tool[], total: number, searchForm: string, rows: (list: Tool[]) => string): string {
  const colors = ["#F59E0B", "#F3E9D2", "#E8590C", "#FFD000", "#D8C7A0"];
  const shown = ours.slice(0, 9);
  const example = ours.find((t) => !isFree(t));
  return `<div class="wrap hero" id="top">
      <h1>Find the <em>right tool.</em><br>Know it <em>works.</em></h1>
      <div class="hero-low">
        <div>
          ${searchForm}
          <div class="chips"><a class="chip" href="/tool?q=json">Fix broken JSON</a><a class="chip" href="/tool?q=web+page">Read a web page</a><a class="chip" href="/tool?q=security">Check for risks</a></div>
        </div>
        <p class="lead">A directory of tools for AI agents. They find one, pay for a single use in USDC, and get the result. No account needed.<br><a class="textlink" href="/how-it-works" style="color:var(--paper)">New here? See how it works</a></p>
      </div>
    </div>
    ${
      shown.length
        ? `<div class="drawer" id="drawer" style="height:${100 + shown.length * 38}vh"><div class="stage">
      <div class="deck">${shown
        .map(
          (t, i) =>
            `<a class="dcard" href="/tool/${escapeHtml(t.namespace)}" data-tab="${toolJob(t) ?? "Tool"}" style="background:${colors[i % 5]};--tab:${6 + (i % 5) * 17}%;z-index:${shown.length - i}"><h3>${escapeHtml(toolTitle(t))}</h3><div class="row"><p>${escapeHtml(toolSummary(t))}</p><div class="price">${priceLabel(t)}</div></div></a>`,
        )
        .join("")}</div>
      <div class="count"><span id="n" data-total="${ours.length}">${ours.length} tools</span><a href="/tool">See every tool</a></div>
    </div></div>`
        : ""
    }
    <div class="wrap pay">
      <h2>If the tool fails, your agent doesn't pay.</h2>
      <ol>
        <li><b>Your agent asks for a tool</b><code>POST /tool/${example ? escapeHtml(example.namespace) : "{name}"}</code></li>
        <li><b>We send back the price</b><code>402 Payment Required${example ? `, ${example.pricing!.costPerCall!.toFixed(2)} USDC on Base` : ""}</code></li>
        <li><b>It signs from its own wallet</b><code>PAYMENT-SIGNATURE</code></li>
        <li><b>The tool runs, then we collect</b><code>200 OK, X-Payment-Settled: true</code></li>
      </ol>
    </div>
    <div class="wrap home-list" id="directory-section">
      <h2 class="section-title">AI Agent Tool Directory</h2>
      ${rows(ours)}
      <a class="btn alt" href="/tool">${total > ours.length ? `See all ${total} listings` : "Open the directory"}</a>
    </div>
    <div class="agent"><div class="wrap">
      <h2>Give this link to your agent.</h2>
      <div class="copy"><code id="agent-link">https://aipages.tech/llms.txt</code><button type="button" class="btn" data-copy="agent-link">Copy</button></div>
      <p style="margin-top:28px"><a class="textlink" href="/connect">Or connect with MCP</a></p>
    </div></div>
    <div class="wrap home-faq">
      <h2>Questions?</h2>
      ${renderQuestions(HOME_QUESTIONS)}
      <a class="btn alt" href="/faq">See all the answers</a>
    </div>
    <div class="wrap sell">
      <h2>Built something agents need?</h2>
      <div><p class="lead">List your API or MCP server for free, and let agents find it here.</p><a class="btn" href="/submit">List a tool</a></div>
    </div>`;
}

const CHIP_SCRIPT = `
document.querySelectorAll("[data-pick]").forEach((b,_,all)=>b.onclick=()=>{
  const pick=b.dataset.pick;let left=0;
  all.forEach(x=>x.setAttribute("aria-pressed",x===b));
  document.querySelectorAll(".tool-card").forEach(c=>{c.hidden=!(pick==="All"||(pick==="Free"?"free" in c.dataset:c.dataset.job===pick));left+=!c.hidden});
  document.querySelectorAll(".group").forEach(h=>{const none=!h.nextElementSibling.nextElementSibling.querySelector(".tool-card:not([hidden])");h.hidden=none;h.nextElementSibling.hidden=none});
  document.getElementById("none").hidden=left>0;
});`;

// Cards tip forward out of the drawer as the visitor scrolls.
const DRAWER_SCRIPT = `
(()=>{
  const drawer=document.getElementById("drawer");if(!drawer)return;
  const cards=[...drawer.querySelectorAll(".dcard")],n=document.getElementById("n"),total=n.dataset.total,calm=matchMedia("(prefers-reduced-motion:reduce)");
  function draw(){
    if(calm.matches){cards.forEach(c=>c.tabIndex=0);return}
    const span=drawer.offsetHeight-innerHeight,p=Math.min(1,Math.max(0,-drawer.getBoundingClientRect().top/span))*(cards.length-1),front=Math.round(p);
    cards.forEach((c,i)=>{const d=i-p,out=Math.min(1,Math.max(0,-d));
      c.style.transform=d>=0?"translate3d(0,"+(-d*46)+"px,"+(-d*110)+"px) rotateX("+(Math.min(d,1)*6)+"deg)":"translate3d(0,"+(out*40)+"px,"+(out*60)+"px) rotateX("+(-out*96)+"deg)";
      c.style.visibility=out>=1||d>6?"hidden":"visible";c.style.opacity=d>5?6-d:1;c.tabIndex=i===front?0:-1});
    n.textContent=(front+1)+" of "+total+" tools";
  }
  let tick=0;const ask=()=>{tick||=requestAnimationFrame(()=>{tick=0;draw()})};
  addEventListener("scroll",ask,{passive:true});addEventListener("resize",ask);calm.addEventListener("change",ask);draw();
})();`;
