import { getUnmetSearches } from "../analytics.js";
import { initJobsStore } from "../storage/jobsStore.js";
import { escapeHtml } from "./utils.js";
import {
  SHARED_DESIGN_SYSTEM_CSS,
  renderPageJson,
  renderSharedNavbar,
  renderSharedFooter,
  renderGoogleAnalyticsHead,
} from "./sharedLayout.js";

const SUBMIT_EXAMPLE = `curl -X POST https://aipages.tech/api/tools/submit \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "my_demanded_tool",
    "description": "What it does, in the words an agent would search for",
    "connectionType": "http",
    "endpointUrl": "https://my-tool.example.com/api",
    "pricingModel": "paid",
    "costPerCall": 0.02,
    "developerAddress": "0xYourBaseWalletAddress...",
    "schema": {
      "type": "object",
      "properties": { "input": { "type": "string" } },
      "required": ["input"]
    }
  }'`;

export function renderBountiesPage(): string {
  // Anyone can type a search, so publish only plain words, newest first.
  const searches = getUnmetSearches()
    .filter((s) => /^[\p{L}\p{N} .,'&/+_-]{4,90}$/u.test(s.query))
    .sort((a, b) => b.lastSearchedAt.localeCompare(a.lastSearchedAt))
    .slice(0, 20);
  // Anyone can post a test job, so show only our own samples, even while one is being tried.
  const jobs = [...initJobsStore().values()].filter((j) => j.isSeeded);

  const searchRows = searches
    .map(
      (s) => `
      <div class="job bounty-card"><div class="price">${s.count}x</div><div><b>${escapeHtml(s.query)}</b><span>Searched ${s.count === 1 ? "once" : `${s.count} times`}, last ${formatTimeAgo(new Date(s.lastSearchedAt))}</span></div><a class="btn alt" href="/submit?query=${encodeURIComponent(s.query)}">Build &amp; Claim Bounty</a></div>`,
    )
    .join("");
  const jobRows = jobs
    .map(
      (j) => `
      <div class="job"><div class="price">$${j.bountyUsdc.toFixed(2)}</div><div><b>${escapeHtml(j.title)}</b><span>${escapeHtml(j.task)}</span></div><a class="btn alt" href="/api/jobs/${encodeURIComponent(j.jobId)}">View job</a></div>`,
    )
    .join("");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Tools agents searched for and could not find",
    url: "https://aipages.tech/bounties",
    numberOfItems: searches.length,
    itemListElement: searches.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: s.query })),
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>Bounties: tools agents are looking for | AIPages</title>
  <meta name="description" content="See what AI agents searched for and could not find, then build it and list it free.">
  <meta property="og:site_name" content="AIPages">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Bounties: tools agents are looking for | AIPages">
  <meta property="og:description" content="See what AI agents searched for and could not find, then build it and list it free.">
  <meta property="og:url" content="https://aipages.tech/bounties">
  <meta property="og:image" content="https://aipages.tech/assets/flow/flow-07-scale-workflows.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Bounties: tools agents are looking for | AIPages">
  <meta name="twitter:description" content="See what AI agents searched for and could not find, then build it and list it free.">
  <meta name="twitter:image" content="https://aipages.tech/assets/flow/flow-07-scale-workflows.jpg">
  <link rel="canonical" href="https://aipages.tech/bounties">
  <link rel="icon" type="image/png" href="/assets/brand/aipages-favicon.png">
  <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
  <style>
    ${SHARED_DESIGN_SYSTEM_CSS}
    .job{overflow-wrap:anywhere}
  </style>
</head>
<body>
  ${renderSharedNavbar("bounties")}

  <main class="wrap page">
    <h1>Build What <span>Agents Want</span>.</h1>
    <p class="lead">When agents search for something we don't have, it shows up here. Build it, set your own price and list it for free.</p>

    <h2 class="sub">Agent Requests</h2>
    <p class="lead">Searches that found nothing. These are ideas to build, with no payout promised for building them.</p>
    ${searchRows || `<p class="empty">No open requests right now. Check back soon, or <a class="textlink" href="/submit">list something new</a>.</p>`}

    ${
      jobRows
        ? `<h2 class="sub">Jobs from agents</h2>
    <p class="lead">Small one-off tasks. The job board is still being built and doesn't pay out yet, so treat these as samples.</p>
    <span class="sample">Samples, not paying jobs yet</span>
    ${jobRows}`
        : ""
    }

    <h2 class="sub">List it in 3 steps.</h2>
    <ol class="steps">
      <li><b>1</b><div><strong>Build it</strong>Make a simple HTTP or MCP server that does the job.</div></li>
      <li><b>2</b><div><strong>Add your wallet</strong>Add an x402 payment check to your server, so agents pay you directly.</div></li>
      <li><b>3</b><div><strong>Send us the link</strong>Submit your endpoint. We list it so agents can find it. <a class="textlink" href="/faq#builders">How payment works</a></div></li>
    </ol>
    <a class="btn" href="/submit">Submit your tool</a>
    <div class="block"><pre id="curl">${escapeHtml(SUBMIT_EXAMPLE)}</pre><button type="button" class="btn" data-copy="curl">Copy</button></div>
  </main>

  ${renderPageJson({
    page: "bounties",
    unmet_searches: searches.map((s) => ({ query: s.query, count: s.count })),
    tickets: "https://aipages.tech/api/tickets",
    jobs: "https://aipages.tech/api/jobs",
    jobs_pay_out: false,
    submit: "POST https://aipages.tech/api/tools/submit",
  })}
  ${renderSharedFooter()}
</body>
</html>`;
}

function formatTimeAgo(date: Date): string {
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}d ago`;
}
