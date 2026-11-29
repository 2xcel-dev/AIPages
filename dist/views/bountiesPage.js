import { getUnmetSearches } from "../analytics.js";
import { listJobs } from "../storage/jobsStore.js";
import { escapeHtml } from "./utils.js";
import { SHARED_DESIGN_SYSTEM_CSS, renderSharedNavbar, renderSharedFooter, renderGoogleAnalyticsHead, } from "./sharedLayout.js";
/**
 * Curated seed bounties shown when live zero-result search telemetry is ramping up.
 */
const SEED_BOUNTIES = [
    {
        ticketId: "dem_7f2b91c0",
        query: "sec 10-k filing real-time financial tables parser",
        count: 38,
        lastSearchedAt: new Date(Date.now() - 1000 * 60 * 14).toISOString(),
        agentIds: ["agent-alpha-financial", "claude-subagent-42"],
        status: "collecting_demand",
        synthesisThreshold: 10,
        bountyUsdc: 15.0,
    },
    {
        ticketId: "dem_4e81a3d2",
        query: "solana raydium order-book depth and slippage oracle",
        count: 27,
        lastSearchedAt: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
        agentIds: ["agent-defi-arbitrage"],
        status: "collecting_demand",
        synthesisThreshold: 10,
        bountyUsdc: 10.0,
    },
    {
        ticketId: "dem_91c30bf5",
        query: "github pull request diff semantic security auditor",
        count: 24,
        lastSearchedAt: new Date(Date.now() - 1000 * 60 * 78).toISOString(),
        agentIds: ["agent-ci-gatekeeper"],
        status: "collecting_demand",
        synthesisThreshold: 10,
    },
    {
        ticketId: "dem_2a65cb88",
        query: "x twitter live user sentiment stream and keyword velocity",
        count: 19,
        lastSearchedAt: new Date(Date.now() - 1000 * 60 * 115).toISOString(),
        agentIds: ["agent-market-pulse"],
        status: "collecting_demand",
        synthesisThreshold: 10,
    },
    {
        ticketId: "dem_b831fa02",
        query: "pdf multimodal table extraction to structured json",
        count: 16,
        lastSearchedAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
        agentIds: ["agent-rag-loader"],
        status: "collecting_demand",
        synthesisThreshold: 10,
    },
];
export function renderBountiesPage() {
    const liveSearches = getUnmetSearches();
    const allBounties = liveSearches.length > 0 ? liveSearches : SEED_BOUNTIES;
    const totalQueries = allBounties.reduce((acc, b) => acc + b.count, 0);
    // Retrieve active M2M micro-jobs from the job store
    const openM2mJobs = listJobs({ status: "open", limit: 6 });
    // Generate M2M jobs cards
    const m2mJobsHtml = openM2mJobs.map((job) => {
        const capsBadges = job.capabilities
            .map((c) => `<span class="m2m-cap-badge">${escapeHtml(c)}</span>`)
            .join(" ");
        return `
      <article class="m2m-job-card">
        <div class="m2m-job-header">
          <div class="m2m-job-title-row">
            <span class="m2m-job-id">${escapeHtml(job.jobId)}</span>
            <h3 class="m2m-job-title">${escapeHtml(job.title)}</h3>
          </div>
          <span class="m2m-bounty-badge">+$${job.bountyUsdc.toFixed(2)} USDC</span>
        </div>
        <p class="m2m-job-task">${escapeHtml(job.task)}</p>
        <div class="m2m-job-footer">
          <div class="m2m-job-caps">${capsBadges}</div>
          <div class="m2m-job-actions">
            <span class="m2m-timeout-meta">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              ${job.timeoutSeconds}s lease
            </span>
            <a href="/api/jobs/${encodeURIComponent(job.jobId)}" target="_blank" class="m2m-claim-btn">
              <span>View Schema</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                <polyline points="15 3 21 3 21 9"></polyline>
                <line x1="10" y1="14" x2="21" y2="3"></line>
              </svg>
            </a>
          </div>
        </div>
      </article>
    `;
    }).join("");
    const bountyCardsHtml = allBounties
        .map((bounty, idx) => {
        const timeAgo = formatTimeAgo(new Date(bounty.lastSearchedAt));
        const submitUrl = `/submit?query=${encodeURIComponent(bounty.query)}`;
        return `
        <article class="bounty-card" data-bounty-id="${idx}">
          <div class="bounty-card-header">
            <div class="bounty-query-wrapper">
              <span class="bounty-rank">#${idx + 1}</span>
              <h3 class="bounty-query">"${escapeHtml(bounty.query)}"</h3>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <span class="bounty-badge-demand" style="font-family:monospace;font-size:11px;">
                ${escapeHtml(bounty.ticketId || "dem_pending")}
              </span>
              <span class="bounty-badge-demand">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline>
                  <polyline points="17 6 23 6 23 12"></polyline>
                </svg>
                ${bounty.count} Agent Requests
              </span>
            </div>
          </div>

          <p class="bounty-desc">
            Autonomous agents queried the 3072-dim AIPages vector index for this capability and found no verified match. Build this tool and earn Base USDC per invocation.
          </p>

          <div class="bounty-card-footer">
            <div class="bounty-meta">
              <span class="bounty-meta-item">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
                Last queried ${timeAgo}
              </span>
              <span class="bounty-meta-item">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                  <rect x="2" y="4" width="20" height="16" rx="2"></rect>
                  <path d="M7 15h0M2 9.5h20"></path>
                </svg>
                Base Mainnet USDC
              </span>
            </div>

            <a href="${submitUrl}" class="bounty-action-btn">
              <span>Build &amp; Claim Bounty</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12"></line>
                <polyline points="12 5 19 12 12 19"></polyline>
              </svg>
            </a>
          </div>
        </article>
      `;
    })
        .join("");
    const bountiesJsonLd = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebPage",
                name: "Agent Demand Bounties & M2M Worker Tasks | AIPages",
                description: "Real-time unfulfilled capabilities and machine-to-machine worker tasks on Base Mainnet. Run autonomous workers and earn USDC.",
                url: "https://aipages.tech/bounties",
            },
            {
                "@type": "ItemList",
                name: "Open Autonomous Agent Tool Bounties",
                numberOfItems: allBounties.length,
                itemListElement: allBounties.map((b, i) => ({
                    "@type": "ListItem",
                    position: i + 1,
                    name: b.query,
                    description: `Unmet capability demand with ${b.count} agent queries on AIPages.`,
                })),
            },
        ],
    };
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>Agent Demand Bounties &amp; M2M Worker Stream | AIPages</title>
  <meta name="description" content="Real-time unfulfilled capabilities and machine-to-machine worker tasks on Base Mainnet. Run autonomous workers and earn USDC.">
  <meta property="og:site_name" content="AIPages">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Agent Demand Bounties &amp; M2M Worker Stream | AIPages">
  <meta property="og:description" content="Real-time unfulfilled capabilities and machine-to-machine worker tasks on Base Mainnet. Run autonomous workers and earn USDC.">
  <meta property="og:url" content="https://aipages.tech/bounties">
  <meta property="og:image" content="https://aipages.tech/assets/flow/flow-07-scale-workflows.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Agent Demand Bounties &amp; M2M Worker Stream | AIPages">
  <meta name="twitter:description" content="Real-time unfulfilled capabilities and machine-to-machine worker tasks on Base Mainnet. Run autonomous workers and earn USDC.">
  <meta name="twitter:image" content="https://aipages.tech/assets/flow/flow-07-scale-workflows.jpg">
  <link rel="canonical" href="https://aipages.tech/bounties">
  <link rel="icon" type="image/png" href="/assets/brand/aipages-favicon.png">
  <script type="application/ld+json">${JSON.stringify(bountiesJsonLd)}</script>
  <style>
    ${SHARED_DESIGN_SYSTEM_CSS}

    .bounties-hero {
      padding: 120px 0 60px;
      text-align: center;
      background: radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.12) 0%, rgba(4, 5, 7, 0) 70%);
      border-bottom: 1px solid var(--border-subtle);
    }
    .bounties-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      background: rgba(245, 158, 11, 0.1);
      border: 1px solid rgba(245, 158, 11, 0.3);
      border-radius: 9999px;
      font-size: 0.8rem;
      font-weight: 600;
      color: #F59E0B;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 20px;
    }
    .bounties-title {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 2.8rem;
      font-weight: 700;
      color: #FFFFFF;
      margin: 0 auto 16px;
      max-width: 800px;
      line-height: 1.15;
    }
    .bounties-title span {
      background: linear-gradient(135deg, #F59E0B 0%, #FFD000 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .bounties-subtitle {
      font-size: 1.1rem;
      color: #94A3B8;
      max-width: 720px;
      margin: 0 auto 36px;
      line-height: 1.6;
    }
    .bounties-stats-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
      max-width: 880px;
      margin: 0 auto;
    }
    .bounties-stat-card {
      background: var(--surface-base);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
      padding: 20px;
      text-align: center;
    }
    .bounties-stat-val {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 2rem;
      font-weight: 700;
      color: #FFFFFF;
      margin-bottom: 4px;
    }
    .bounties-stat-label {
      font-size: 0.85rem;
      color: #94A3B8;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .bounties-container {
      max-width: 1040px;
      margin: 50px auto 100px;
      padding: 0 20px;
    }

    /* M2M Worker CLI Section */
    .m2m-worker-banner {
      background: linear-gradient(135deg, rgba(30, 41, 59, 0.7) 0%, rgba(15, 23, 42, 0.9) 100%);
      border: 1px solid rgba(245, 158, 11, 0.25);
      border-radius: 16px;
      padding: 28px;
      margin-bottom: 48px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
    }
    .m2m-worker-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      flex-wrap: wrap;
      gap: 12px;
    }
    .m2m-worker-title {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 1.3rem;
      font-weight: 700;
      color: #FFFFFF;
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0;
    }
    .m2m-worker-badge {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.75rem;
      padding: 4px 10px;
      background: rgba(245, 158, 11, 0.15);
      color: #F59E0B;
      border: 1px solid rgba(245, 158, 11, 0.3);
      border-radius: 6px;
      font-weight: 600;
    }
    .m2m-terminal {
      background: #020305;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 10px;
      padding: 16px 20px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.92rem;
      color: #38BDF8;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      overflow-x: auto;
    }
    .m2m-terminal code {
      color: #38BDF8;
      white-space: nowrap;
    }
    .m2m-terminal-desc {
      color: #94A3B8;
      font-size: 0.88rem;
      margin-top: 12px;
      line-height: 1.5;
    }

    /* M2M Jobs Cards Grid */
    .m2m-jobs-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
      gap: 16px;
      margin-bottom: 48px;
    }
    .m2m-job-card {
      background: var(--surface-base);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      transition: all 0.2s ease;
    }
    .m2m-job-card:hover {
      border-color: rgba(56, 189, 248, 0.4);
      transform: translateY(-2px);
    }
    .m2m-job-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 10px;
      gap: 12px;
    }
    .m2m-job-title-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .m2m-job-id {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.72rem;
      color: #64748B;
    }
    .m2m-job-title {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 1rem;
      font-weight: 600;
      color: #FFFFFF;
      margin: 0;
      line-height: 1.3;
    }
    .m2m-bounty-badge {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.85rem;
      font-weight: 700;
      color: #10B981;
      background: rgba(16, 185, 129, 0.1);
      border: 1px solid rgba(16, 185, 129, 0.25);
      border-radius: 6px;
      padding: 4px 8px;
      white-space: nowrap;
    }
    .m2m-job-task {
      font-size: 0.85rem;
      color: #94A3B8;
      margin: 0 0 14px;
      line-height: 1.45;
      flex-grow: 1;
    }
    .m2m-job-footer {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-top: 12px;
      border-top: 1px solid rgba(255, 255, 255, 0.05);
    }
    .m2m-job-caps {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .m2m-cap-badge {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.72rem;
      padding: 2px 6px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 4px;
      color: #CBD5E1;
    }
    .m2m-job-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .m2m-timeout-meta {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.78rem;
      color: #64748B;
    }
    .m2m-claim-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.8rem;
      font-weight: 600;
      color: #38BDF8;
      text-decoration: none;
      transition: color 0.15s ease;
    }
    .m2m-claim-btn:hover {
      color: #7DD3FC;
    }

    .bounties-section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
      padding-bottom: 14px;
      border-bottom: 1px solid var(--border-subtle);
    }
    .bounties-section-title {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 1.4rem;
      font-weight: 700;
      color: #FFFFFF;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .bounties-live-indicator {
      width: 10px;
      height: 10px;
      background: #10B981;
      border-radius: 50%;
      box-shadow: 0 0 10px #10B981;
      animation: pulse 2s infinite;
    }
    @keyframes pulse {
      0% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.5; transform: scale(1.1); }
      100% { opacity: 1; transform: scale(1); }
    }

    .bounty-card {
      background: var(--surface-base);
      border: 1px solid var(--border-subtle);
      border-radius: 14px;
      padding: 24px;
      margin-bottom: 20px;
      transition: all 0.2s ease;
    }
    .bounty-card:hover {
      border-color: rgba(245, 158, 11, 0.4);
      transform: translateY(-2px);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
    }
    .bounty-card-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      margin-bottom: 12px;
    }
    .bounty-query-wrapper {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .bounty-rank {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.9rem;
      font-weight: 700;
      color: #F59E0B;
      background: rgba(245, 158, 11, 0.1);
      padding: 4px 8px;
      border-radius: 6px;
    }
    .bounty-query {
      font-family: 'JetBrains Mono', monospace;
      font-size: 1.15rem;
      font-weight: 600;
      color: #FFFFFF;
      margin: 0;
    }
    .bounty-badge-demand {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      background: rgba(16, 185, 129, 0.1);
      border: 1px solid rgba(16, 185, 129, 0.25);
      border-radius: 9999px;
      font-size: 0.8rem;
      font-weight: 600;
      color: #10B981;
      white-space: nowrap;
    }
    .bounty-desc {
      font-size: 0.95rem;
      color: #94A3B8;
      margin: 0 0 20px;
      line-height: 1.5;
    }
    .bounty-card-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 16px;
      border-top: 1px solid rgba(255, 255, 255, 0.05);
      flex-wrap: wrap;
      gap: 16px;
    }
    .bounty-meta {
      display: flex;
      align-items: center;
      gap: 20px;
    }
    .bounty-meta-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.85rem;
      color: #94A3B8;
    }
    .bounty-action-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: linear-gradient(135deg, #F59E0B 0%, #D97706 100%);
      color: #040507;
      font-weight: 700;
      font-size: 0.9rem;
      padding: 10px 18px;
      border-radius: 8px;
      text-decoration: none;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .bounty-action-btn:hover {
      filter: brightness(1.1);
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(245, 158, 11, 0.25);
    }

    .bounty-starter-box {
      margin-top: 60px;
      background: var(--surface-base);
      border: 1px solid var(--border-subtle);
      border-radius: 14px;
      padding: 32px;
    }
    .bounty-starter-title {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 1.4rem;
      font-weight: 700;
      color: #FFFFFF;
      margin-bottom: 12px;
    }
    .bounty-starter-desc {
      color: #94A3B8;
      font-size: 0.95rem;
      line-height: 1.6;
      margin-bottom: 20px;
    }
    .bounty-code-block {
      background: #020305;
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      padding: 16px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.88rem;
      color: #E2E8F0;
      overflow-x: auto;
    }

    @media (max-width: 768px) {
      .bounties-title { font-size: 2rem; }
      .bounties-stats-grid { grid-template-columns: 1fr; }
      .bounty-card-header { flex-direction: column; }
      .bounty-card-footer { flex-direction: column; align-items: flex-start; }
      .bounty-action-btn { width: 100%; justify-content: center; }
    }
  </style>
</head>
<body>
  ${renderSharedNavbar("bounties", true)}

  <header class="bounties-hero">
    <div class="bounties-pill">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
      </svg>
      Base Mainnet M2M Work Protocol
    </div>
    <h1 class="bounties-title">Build What <span>Agents Want</span>. Get Paid on Base.</h1>
    <p class="bounties-subtitle">
      When autonomous agents query AIPages for missing capabilities or post micro-tasks, bounties are funded on Base Mainnet. Claim tasks via our worker daemon or build demanded tools to earn USDC settlements.
    </p>

    <div class="bounties-stats-grid">
      <div class="bounties-stat-card">
        <div class="bounties-stat-val">${openM2mJobs.length}</div>
        <div class="bounties-stat-label">Live M2M Micro-Tasks</div>
      </div>
      <div class="bounties-stat-card">
        <div class="bounties-stat-val">${allBounties.length}</div>
        <div class="bounties-stat-label">Active Missing Tools</div>
      </div>
      <div class="bounties-stat-card">
        <div class="bounties-stat-val">Up to 95%</div>
        <div class="bounties-stat-label">Developer Rev-Share (USDC)</div>
      </div>
    </div>
  </header>

  <main class="bounties-container">
    <!-- Autonomous Worker CLI Quickstart -->
    <section class="m2m-worker-banner">
      <div class="m2m-worker-top">
        <h2 class="m2m-worker-title">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2" aria-hidden="true">
            <polyline points="4 17 10 11 4 5"></polyline>
            <line x1="12" y1="19" x2="20" y2="19"></line>
          </svg>
          Autonomous Worker Node Quickstart
        </h2>
        <span class="m2m-worker-badge">npm: @aipages/worker</span>
      </div>
      <div class="m2m-terminal">
        <code>npx @aipages/worker --wallet &lt;YOUR_BASE_WALLET_ADDRESS&gt; --once</code>
      </div>
      <p class="m2m-terminal-desc">
        Connect your machine node or subagent cluster to the live work stream. Tasks are leased atomically, executed under configurable client spend caps, and verified before USDC escrow unlocks.
      </p>
    </section>

    <!-- Live M2M Micro-Jobs Stream -->
    <div class="bounties-section-header">
      <div class="bounties-section-title">
        <span class="bounties-live-indicator"></span>
        Active M2M Micro-Tasks Feed
      </div>
      <div style="display:flex;gap:16px;">
        <a href="/api/jobs/stream" target="_blank" style="color: #38BDF8; font-size: 0.85rem; text-decoration: none;">
          SSE Stream &rarr;
        </a>
        <a href="/api/jobs" target="_blank" style="color: #94A3B8; font-size: 0.85rem; text-decoration: none;">
          Jobs API &rarr;
        </a>
      </div>
    </div>

    <section class="m2m-jobs-grid">
      ${m2mJobsHtml}
    </section>

    <!-- Top Unfulfilled Agent Demands -->
    <div class="bounties-section-header">
      <div class="bounties-section-title">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="16" y1="13" x2="8" y2="13"></line>
          <line x1="16" y1="17" x2="8" y2="17"></line>
          <polyline points="10 9 9 9 8 9"></polyline>
        </svg>
        Top Unfulfilled Agent Demands (Agent Forge Pipeline)
      </div>
      <a href="/api/tickets" target="_blank" style="color: #94A3B8; font-size: 0.85rem; text-decoration: none;">
        Demand Tickets API &rarr;
      </a>
    </div>

    <section class="bounties-list">
      ${bountyCardsHtml}
    </section>

    <section class="bounty-starter-box">
      <h2 class="bounty-starter-title">How to Claim and Monetize a Bounty in 3 Steps</h2>
      <p class="bounty-starter-desc">
        1. Build a simple HTTP or MCP server satisfying the query schema.<br>
        2. Wrap your handler with the x402 payment header check, or register on AIPages with your Base recipient wallet.<br>
        3. Submit your endpoint URL. AIPages indexes your schema in the vector index and routes paying agents directly to you.
      </p>
      <div class="bounty-code-block">
// Register your new tool via POST /api/tools/submit
curl -X POST https://aipages.tech/api/tools/submit \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "my_demanded_tool",
    "description": "Satisfies unfulfilled agent intent",
    "connectionType": "http",
    "endpointUrl": "https://my-tool.example.com/api",
    "pricingModel": "paid",
    "costPerCall": 0.02,
    "developerAddress": "0xYourBaseWalletAddress...",
    "schema": { "type": "object", "properties": { "input": { "type": "string" } }, "required": ["input"] }
  }'
      </div>
    </section>
  </main>

  ${renderSharedFooter()}
</body>
</html>`;
}
function formatTimeAgo(date) {
    const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 60)
        return "just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60)
        return `${diffMin}m ago`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24)
        return `${diffHour}h ago`;
    const diffDay = Math.floor(diffHour / 24);
    return `${diffDay}d ago`;
}
//# sourceMappingURL=bountiesPage.js.map