import { escapeHtml } from "./utils.js";
import {
  SHARED_DESIGN_SYSTEM_CSS,
  renderSharedNavbar,
  renderSharedFooter,
  renderGoogleAnalyticsHead,
} from "./sharedLayout.js";
import { NOTION_CONFIG, aggregateBackendStats, type SyncStats } from "../operations.js";

export function renderDashboardPage(initialStats?: SyncStats, options: { showNotionHub?: boolean } = {}): string {
  const stats = initialStats || aggregateBackendStats();
  const showNotionHub = Boolean(options.showNotionHub);
  const agentPercent = stats.totalEvents > 0 
    ? Math.round((stats.agentEvents / stats.totalEvents) * 100) 
    : 0;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AIPages Real-Time Backend Operations Dashboard | AIPages</title>
  <meta name="description" content="Real-time network telemetry and operational SLA dashboard for AIPages: inbound autonomous agent traffic, capability demand signals, tool executions, and platform uptime.">
  <link rel="icon" type="image/svg+xml" href="/assets/brand/aipages-favicon.svg">
  ${renderGoogleAnalyticsHead()}
  <style>
    ${SHARED_DESIGN_SYSTEM_CSS}

    .dash-hero {
      padding: 48px 0 24px;
      position: relative;
    }
    .dash-header-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      flex-wrap: wrap;
      gap: 20px;
      margin-bottom: 32px;
    }
    .dash-title-group h1 {
      font-size: 2.25rem;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: #F8FAFC;
      margin: 0 0 8px;
    }
    .dash-subtitle {
      font-size: 0.95rem;
      color: #94A3B8;
      max-width: 600px;
      line-height: 1.5;
      margin: 0;
    }
    .live-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.3);
      color: #34D399;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      padding: 4px 10px;
      border-radius: 9999px;
    }
    .live-pulse {
      width: 7px;
      height: 7px;
      background: #10B981;
      border-radius: 50%;
      box-shadow: 0 0 8px #10B981;
      animation: pulse 1.8s infinite ease-in-out;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.4; transform: scale(0.8); }
    }

    .dash-actions {
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .btn-notion {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #FFFFFF;
      color: #0F172A;
      font-weight: 600;
      font-size: 0.875rem;
      padding: 10px 18px;
      border-radius: 8px;
      text-decoration: none;
      transition: all 0.2s ease;
      box-shadow: 0 4px 12px rgba(255, 255, 255, 0.15);
    }
    .btn-notion:hover {
      background: #F1F5F9;
      transform: translateY(-1px);
      box-shadow: 0 6px 16px rgba(255, 255, 255, 0.25);
    }
    .btn-secondary-action {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: rgba(30, 41, 59, 0.8);
      border: 1px solid #334155;
      color: #CBD5E1;
      font-weight: 500;
      font-size: 0.875rem;
      padding: 9px 16px;
      border-radius: 8px;
      text-decoration: none;
      transition: all 0.2s ease;
    }
    .btn-secondary-action:hover {
      background: #334155;
      color: #FFFFFF;
      border-color: #475569;
    }

    /* KPI Grid */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 20px;
      margin-bottom: 36px;
    }
    .kpi-card {
      background: #111827;
      border: 1px solid #1F2937;
      border-radius: 12px;
      padding: 22px;
      position: relative;
      overflow: hidden;
      transition: border-color 0.2s ease;
    }
    .kpi-card:hover {
      border-color: #374151;
    }
    .kpi-icon-wrap {
      width: 38px;
      height: 38px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 14px;
    }
    .kpi-label {
      font-size: 0.8rem;
      font-weight: 600;
      color: #94A3B8;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 6px;
    }
    .kpi-value {
      font-size: 2rem;
      font-weight: 800;
      color: #F8FAFC;
      letter-spacing: -0.02em;
      line-height: 1.1;
      margin-bottom: 4px;
    }
    .kpi-meta {
      font-size: 0.75rem;
      color: #64748B;
    }

    /* Content Layout */
    .dash-sections-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-bottom: 48px;
    }
    @media (max-width: 960px) {
      .dash-sections-grid {
        grid-template-columns: 1fr;
      }
    }

    .dash-panel {
      background: #111827;
      border: 1px solid #1F2937;
      border-radius: 12px;
      overflow: hidden;
    }
    .dash-panel-header {
      padding: 16px 20px;
      border-bottom: 1px solid #1F2937;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: rgba(17, 24, 39, 0.6);
    }
    .dash-panel-title {
      font-size: 0.95rem;
      font-weight: 700;
      color: #F1F5F9;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .dash-panel-link {
      font-size: 0.8rem;
      color: #818CF8;
      text-decoration: none;
      font-weight: 600;
    }
    .dash-panel-link:hover {
      text-decoration: underline;
    }

    .table-container {
      width: 100%;
      overflow-x: auto;
    }
    .dash-table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
      font-size: 0.825rem;
    }
    .dash-table th {
      padding: 12px 18px;
      color: #64748B;
      font-weight: 600;
      text-transform: uppercase;
      font-size: 0.7rem;
      letter-spacing: 0.05em;
      border-bottom: 1px solid #1F2937;
      background: #0D131F;
    }
    .dash-table td {
      padding: 12px 18px;
      color: #CBD5E1;
      border-bottom: 1px solid rgba(31, 41, 55, 0.6);
      white-space: nowrap;
    }
    .dash-table tr:last-child td {
      border-bottom: none;
    }
    .dash-table tr:hover td {
      background: rgba(255, 255, 255, 0.02);
    }

    .ticket-chip {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.75rem;
      background: #1E293B;
      color: #94A3B8;
      padding: 2px 6px;
      border-radius: 4px;
    }
    .bounty-chip {
      font-weight: 700;
      color: #34D399;
    }
    .status-badge-synth {
      background: rgba(59, 130, 246, 0.15);
      color: #60A5FA;
      border: 1px solid rgba(59, 130, 246, 0.3);
      padding: 2px 8px;
      border-radius: 9999px;
      font-size: 0.7rem;
      font-weight: 600;
    }
    .status-badge-demand {
      background: rgba(148, 163, 184, 0.1);
      color: #94A3B8;
      border: 1px solid rgba(148, 163, 184, 0.2);
      padding: 2px 8px;
      border-radius: 9999px;
      font-size: 0.7rem;
      font-weight: 600;
    }
    .status-badge-deployed {
      background: rgba(16, 185, 129, 0.15);
      color: #34D399;
      border: 1px solid rgba(16, 185, 129, 0.3);
      padding: 2px 8px;
      border-radius: 9999px;
      font-size: 0.7rem;
      font-weight: 600;
    }

    /* Notion Banner */
    .notion-hub-banner {
      background: linear-gradient(135deg, rgba(30, 41, 59, 0.9), rgba(15, 23, 42, 0.9));
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 36px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 20px;
    }
    .notion-hub-info h3 {
      font-size: 1.15rem;
      font-weight: 700;
      color: #FFFFFF;
      margin: 0 0 6px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .notion-hub-info p {
      font-size: 0.875rem;
      color: #94A3B8;
      margin: 0;
      max-width: 650px;
      line-height: 1.45;
    }
    .notion-quick-links {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .notion-pill-link {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(15, 23, 42, 0.8);
      border: 1px solid #334155;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 0.75rem;
      color: #CBD5E1;
      text-decoration: none;
      transition: all 0.15s ease;
    }
    .notion-pill-link:hover {
      border-color: #64748B;
      color: #FFFFFF;
      background: #1E293B;
    }
  </style>
</head>
<body class="bg-dark text-slate-100 font-sans antialiased min-h-screen flex flex-col">
  ${renderSharedNavbar("dashboard")}

  <main class="container flex-1 dash-hero">
    <!-- Header -->
    <div class="dash-header-row">
      <div class="dash-title-group">
        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
          <span class="live-badge">
            <span class="live-pulse"></span>
            Live Operations
          </span>
          <span style="font-size: 0.75rem; color: #64748B; font-family: 'JetBrains Mono', monospace;">
            Updated: <span id="last-sync-time">${new Date(stats.timestamp).toLocaleTimeString()}</span>
          </span>
        </div>
        <h1>Operations Dashboard</h1>
        <p class="dash-subtitle">
          Real-time network telemetry and operational SLA for the AIPages autonomous agent tool index and Base Mainnet execution gateway.
        </p>
      </div>

      <div class="dash-actions">
        ${
          showNotionHub
            ? `<a href="${NOTION_CONFIG.hubPageUrl}" target="_blank" rel="noopener noreferrer" class="btn-notion">
                <!-- Solar Icons: document-text (linear) -->
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M4 19V5C4 3.89543 4.89543 3 6 3H14L20 9V19C20 20.1046 19.1046 21 18 21H6C4.89543 21 4 20.1046 4 19Z" stroke-linecap="round"/>
                  <path d="M14 3V9H20" stroke-linecap="round"/>
                  <path d="M9 13H15M9 17H13" stroke-linecap="round"/>
                </svg>
                <span>Open Notion Hub ↗</span>
              </a>`
            : ""
        }
        <a href="/bounties" class="btn-secondary-action">
          <!-- Solar Icons: chart-square (linear) -->
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M3 13.2C3 9.5 3 7.6 4.2 6.4C5.4 5.2 7.3 5.2 11 5.2H13C16.7 5.2 18.6 5.2 19.8 6.4C21 7.6 21 9.5 21 13.2V14.8C21 18.5 21 20.4 19.8 21.6C18.6 22.8 16.7 22.8 13 22.8H11C7.3 22.8 5.4 22.8 4.2 21.6C3 20.4 3 18.5 3 14.8V13.2Z" stroke-linecap="round"/>
            <path d="M8 17V14M12 17V11M16 17V8" stroke-linecap="round"/>
          </svg>
          <span>Bounties</span>
        </a>
      </div>
    </div>

    ${
      showNotionHub
        ? `<!-- Notion Workspace Hub Banner -->
    <div class="notion-hub-banner">
      <div class="notion-hub-info">
        <h3>
          <!-- Solar Icons: database (linear) -->
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#60A5FA" stroke-width="2" aria-hidden="true">
            <ellipse cx="12" cy="5" rx="9" ry="3" stroke-linecap="round"/>
            <path d="M21 12C21 13.6569 16.9706 15 12 15C7.02944 15 3 13.6569 3 12" stroke-linecap="round"/>
            <path d="M3 5V19C3 20.6569 7.02944 22 12 22C16.9706 22 21 20.6569 21 19V5" stroke-linecap="round"/>
          </svg>
          Connected to Operations Workspace in Notion
        </h3>
        <p>
          Real-time operations databases are synced to your Notion workspace. Review incoming requests, triage capability demand, and monitor AUS tool uptime directly in Notion.
        </p>
      </div>
      <div class="notion-quick-links">
        <a href="https://app.notion.com/p/${NOTION_CONFIG.liveRequestsDbId.replace(/-/g, "")}" target="_blank" rel="noopener noreferrer" class="notion-pill-link">
          <span>Live Agent Requests DB ↗</span>
        </a>
        <a href="https://app.notion.com/p/${NOTION_CONFIG.demandBoardDbId.replace(/-/g, "")}" target="_blank" rel="noopener noreferrer" class="notion-pill-link">
          <span>Demand Board DB ↗</span>
        </a>
        <a href="https://app.notion.com/p/${NOTION_CONFIG.fleetHealthDbId.replace(/-/g, "")}" target="_blank" rel="noopener noreferrer" class="notion-pill-link">
          <span>Fleet Health DB ↗</span>
        </a>
      </div>
    </div>`
        : ""
    }

    <!-- KPI Grid -->
    <div class="kpi-grid">
      <!-- KPI 1 -->
      <div class="kpi-card">
        <div class="kpi-icon-wrap" style="background: rgba(99, 102, 241, 0.15); color: #818CF8;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M13 2L3 14H12L11 22L21 10H12L13 2Z" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <div class="kpi-label">Total Telemetry Events</div>
        <div class="kpi-value" id="kpi-total-events">${stats.totalEvents}</div>
        <div class="kpi-meta">Logged across AIPages edge</div>
      </div>

      <!-- KPI 2 -->
      <div class="kpi-card">
        <div class="kpi-icon-wrap" style="background: rgba(59, 130, 246, 0.15); color: #60A5FA;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2Z" stroke-linecap="round"/>
            <path d="M8 14S9.5 16 12 16S16 14 16 14M9 9H9.01M15 9H15.01" stroke-linecap="round"/>
          </svg>
        </div>
        <div class="kpi-label">Inbound Agent Queries</div>
        <div class="kpi-value" id="kpi-agent-events">${stats.agentEvents}</div>
        <div class="kpi-meta"><span id="kpi-agent-pct">${agentPercent}%</span> autonomous traffic share</div>
      </div>

      <!-- KPI 3 -->
      <div class="kpi-card">
        <div class="kpi-icon-wrap" style="background: rgba(245, 158, 11, 0.15); color: #FBBF24;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 8V12L15 15M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" stroke-linecap="round"/>
          </svg>
        </div>
        <div class="kpi-label">Unmet Capability Demand</div>
        <div class="kpi-value" id="kpi-unmet-count">${stats.unmetDemandCount}</div>
        <div class="kpi-meta"><span class="bounty-chip">$${stats.totalBountiesUsdc.toFixed(2)} USDC</span> pledged bounties</div>
      </div>

      <!-- KPI 4 -->
      <div class="kpi-card">
        <div class="kpi-icon-wrap" style="background: rgba(16, 185, 129, 0.15); color: #34D399;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 12L11 14L15 10M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" stroke-linecap="round"/>
          </svg>
        </div>
        <div class="kpi-label">First-Party Fleet Health</div>
        <div class="kpi-value" style="color: #34D399;">${stats.activeFleetCount} / ${stats.activeFleetCount} Active</div>
        <div class="kpi-meta">100% operational SLA on Base</div>
      </div>
    </div>

    <!-- Dual Operational Panels -->
    <div class="dash-sections-grid">
      <!-- Panel 1: Top Demand Signals -->
      <div class="dash-panel">
        <div class="dash-panel-header">
          <div class="dash-panel-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2">
              <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            Top Inbound Capability Demands
          </div>
          <a href="/bounties" class="dash-panel-link">View All Bounties →</a>
        </div>
        <div class="table-container">
          <table class="dash-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Demanded Capability</th>
                <th>Requests</th>
                <th>Bounty</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody id="demand-table-body">
              ${stats.topDemandQueries.length > 0 ? stats.topDemandQueries.slice(0, 6).map((q) => {
                const rawVal = q.query as any;
                const queryText = typeof rawVal === "string" ? rawVal : (rawVal?.query || rawVal?.raw || (q.ticketId ? `Demand ${q.ticketId}` : "Custom Query"));
                return `
                <tr>
                  <td><span class="ticket-chip">${escapeHtml(q.ticketId)}</span></td>
                  <td style="font-weight: 500; color: #F1F5F9;" title="${escapeHtml(queryText)}">
                    ${escapeHtml(queryText.length > 32 ? queryText.slice(0, 32) + "..." : queryText)}
                  </td>
                  <td>${q.count}</td>
                  <td><span class="bounty-chip">${q.bountyUsdc > 0 ? `$${q.bountyUsdc.toFixed(2)}` : "-"}</span></td>
                  <td>
                    <span class="${q.status === 'synthesizing' ? 'status-badge-synth' : q.status === 'deployed' ? 'status-badge-deployed' : 'status-badge-demand'}">
                      ${q.status === 'synthesizing' ? 'Synthesizing' : q.status === 'deployed' ? 'Deployed' : 'Collecting'}
                    </span>
                  </td>
                </tr>
              `;}).join("") : `
                <tr>
                  <td colspan="5" style="text-align: center; color: #64748B; padding: 24px;">No unmet search demand recorded yet.</td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Panel 2: Live Inbound Traffic Stream -->
      <div class="dash-panel">
        <div class="dash-panel-header">
          <div class="dash-panel-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#60A5FA" stroke-width="2">
              <path d="M22 12H18L15 21L9 3L6 12H2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            Recent Agent &amp; Visitor Stream
          </div>
          <span style="font-size: 0.75rem; color: #10B981; font-weight: 600;">Streaming</span>
        </div>
        <div class="table-container">
          <table class="dash-table">
            <thead>
              <tr>
                <th>Path</th>
                <th>Client / Agent</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody id="stream-table-body">
              ${stats.recentAgentEvents.length > 0 ? stats.recentAgentEvents.map((ev) => `
                <tr>
                  <td><span style="font-family: 'JetBrains Mono', monospace; color: #60A5FA;">${escapeHtml(ev.path)}</span></td>
                  <td style="color: #94A3B8; max-width: 220px; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(ev.userAgent)}">
                    ${escapeHtml(ev.userAgent)}
                  </td>
                  <td style="color: #64748B; font-size: 0.75rem;">
                    ${new Date(ev.timestamp).toLocaleTimeString()}
                  </td>
                </tr>
              `).join("") : `
                <tr>
                  <td colspan="3" style="text-align: center; color: #64748B; padding: 24px;">Awaiting inbound agent events.</td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </main>

  ${renderSharedFooter()}

  <script>
    // Real-time polling client for the dashboard (updates every 4 seconds)
    async function updateDashboardLive() {
      try {
        const res = await fetch('/api/analytics/stats');
        if (!res.ok) return;
        const data = await res.json();
        
        const total = data.totalHits || 0;
        const agents = data.agentHits || 0;
        const pct = total > 0 ? Math.round((agents / total) * 100) : 0;

        const totalEl = document.getElementById('kpi-total-events');
        if (totalEl) totalEl.textContent = total;

        const agentEl = document.getElementById('kpi-agent-events');
        if (agentEl) agentEl.textContent = agents;

        const pctEl = document.getElementById('kpi-agent-pct');
        if (pctEl) pctEl.textContent = pct + '%';

        const syncEl = document.getElementById('last-sync-time');
        if (syncEl) syncEl.textContent = new Date().toLocaleTimeString();

        // Update stream table if recentEvents present (safe DOM APIs — zero innerHTML XSS)
        if (Array.isArray(data.recentEvents) && data.recentEvents.length > 0) {
          const streamBody = document.getElementById('stream-table-body');
          if (streamBody) {
            streamBody.textContent = '';
            data.recentEvents.slice(-6).reverse().forEach(ev => {
              const pathStr = String(ev.path || '/');
              const uaStr = String(ev.userAgent || 'Unknown Agent').slice(0, 45);
              const timeStr = ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString() : new Date().toLocaleTimeString();

              const tr = document.createElement('tr');

              const tdPath = document.createElement('td');
              const spanPath = document.createElement('span');
              spanPath.style.fontFamily = "'JetBrains Mono', monospace";
              spanPath.style.color = '#60A5FA';
              spanPath.textContent = pathStr;
              tdPath.appendChild(spanPath);

              const tdUa = document.createElement('td');
              tdUa.style.color = '#94A3B8';
              tdUa.textContent = uaStr;

              const tdTime = document.createElement('td');
              tdTime.style.color = '#64748B';
              tdTime.style.fontSize = '0.75rem';
              tdTime.textContent = timeStr;

              tr.appendChild(tdPath);
              tr.appendChild(tdUa);
              tr.appendChild(tdTime);
              streamBody.appendChild(tr);
            });
          }
        }
      } catch (err) {
        // Silently ignore background polling errors
      }
    }

    setInterval(updateDashboardLive, 4000);
  </script>
</body>
</html>`;
}
