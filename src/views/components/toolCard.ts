import { type Tool, deriveReliability } from "../../types.js";
import { escapeHtml } from "../utils.js";
import { isFree, isUpgrading, priceLabel, toolJob, toolStanding, toolSummary, toolTitle } from "../toolCopy.js";

function formatTimestamp(date: Date | null | undefined): string {
  if (!date) return "Never checked";
  try {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return "Never checked";
    return d.toUTCString();
  } catch {
    return "Never checked";
  }
}

function formatRelativeTime(date: Date | null | undefined): string {
  if (!date) return "Never checked";
  try {
    const d = date instanceof Date ? date : new Date(date);
    const ms = Date.now() - d.getTime();
    if (isNaN(ms)) return "Never checked";
    const seconds = Math.floor(ms / 1000);
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  } catch {
    return "Never checked";
  }
}

export const CORE_AUS_NAMES = new Set([
  "schema_sanitizer",
  "financial_audit",
  "verification_oracle",
  "geospatial_verifier",
  "cron_parser",
  "pii_redactor",
  "token_counter",
  "webhook_signer",
  "sentiment_scorer",
  "json_diff_engine",
  "regex_synthesizer",
  "jwt_inspector",
  "markdown_ast",
  "rate_limiter_calc",
  "ip_reputation",
  "dependency_auditor",
]);

export function classifyToolGroup(tool: Tool): "core" | "mesh" | "framework" {
  const lowerName = (tool.name || "").toLowerCase();
  const isFirstParty = Boolean(
    tool.isFirstParty ??
      tool.developer?.isFirstParty ??
      tool.namespace?.startsWith("net.2xcel.aus"),
  );
  if (
    CORE_AUS_NAMES.has(lowerName) ||
    (isFirstParty &&
      (tool.pricing?.costPerCall ?? 0) <= 0.05 &&
      (tool.pricing?.costPerCall ?? 0) > 0)
  ) {
    return "core";
  }
  if (
    isFirstParty ||
    (tool.pricing?.model === "paid" && (tool.pricing?.costPerCall ?? 0) > 0)
  ) {
    return "mesh";
  }
  return "framework";
}

/**
 * Render a high-contrast vector Solar Icon glyph for a tool group.
 */
export function renderCategoryGlyphSvg(group: "core" | "mesh" | "framework"): string {
  if (group === "core") {
    // Solar Icon: cpu-bolt
    return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
      <path d="M10 17H14C15.4142 17 16.1213 17 16.5607 16.5607C17 16.1213 17 15.4142 17 14V10C17 8.58579 17 7.87868 16.5607 7.43934C16.1213 7 15.4142 7 14 7H10C8.58579 7 7.87868 7 7.43934 7.43934C7 7.87868 7 8.58579 7 10V14C7 15.4142 7 16.1213 7.43934 16.5607C7.87868 17 8.58579 17 10 17Z" stroke-linecap="round"/>
      <path d="M12.4286 10L11 12H13L11.5714 14" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M12 20C8.22876 20 6.34315 20 5.17157 18.8284C4 17.6569 4 15.7712 4 12C4 8.22876 4 6.34315 5.17157 5.17157C6.34315 4 8.22876 4 12 4C15.7712 4 17.6569 4 18.8284 5.17157C20 6.34315 20 8.22876 20 12C20 15.7712 20 17.6569 18.8284 18.8284C17.6569 20 15.7712 20 12 20Z" stroke-linecap="round"/>
    </svg>`;
  }
  if (group === "mesh") {
    // Solar Icon: layers-minimalistic
    return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
      <path d="M16.2127 10.8085L19.0212 9.68508C21.0071 8.89073 22 8.49355 22 8C22 7.50645 21.0071 7.10927 19.0212 6.31492L16.2127 5.19153C14.2268 4.39718 13.2339 4 12 4C10.7661 4 9.77318 4.39718 7.7873 5.19153L4.97883 6.31492C2.99294 7.10927 2 7.50645 2 8C2 8.49355 2.99294 8.89073 4.97883 9.68508L7.7873 10.8085C9.77318 11.6028 10.7661 12 12 12C13.2339 12 14.2268 11.6028 16.2127 10.8085Z" stroke-linecap="round"/>
      <path d="M22 12C22 12 21.0071 12.8907 19.0212 13.6851L16.2127 14.8085C14.2268 15.6028 13.2339 16 12 16C10.7661 16 9.77318 15.6028 7.7873 14.8085L4.97883 13.6851C2.99294 12.8907 2 12 2 12" stroke-linecap="round"/>
      <path d="M22 16C22 16 21.0071 16.8907 19.0212 17.6851L16.2127 18.8085C14.2268 19.6028 13.2339 20 12 20C10.7661 20 9.77318 19.6028 7.7873 18.8085L4.97883 17.6851C2.99294 16.8907 2 16 2 16" stroke-linecap="round"/>
    </svg>`;
  }
  // Framework: Solar Icon code-circle
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
    <circle cx="12" cy="12" r="10" stroke-linecap="round"/>
    <path d="M9 8.5L5.5 12L9 15.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M15 8.5L18.5 12L15 15.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M13.5 7L10.5 17" stroke-linecap="round"/>
  </svg>`;
}

/**
 * Derive a clean, human-understandable Use Case badge for each tool.
 */
export function deriveToolUseCase(tool: Tool): string {
  const name = (tool.name || "").toLowerCase();
  const desc = (tool.description || "").toLowerCase();

  if (name.includes("sanitizer") || desc.includes("sanitiz") || desc.includes("xss")) {
    return "Input Security & Sanitization";
  }
  if (
    name.includes("financial") ||
    name.includes("audit") ||
    desc.includes("reconcil") ||
    desc.includes("ledger")
  ) {
    return "Finance & Ledger Reconciliation";
  }
  if (
    name.includes("oracle") ||
    name.includes("verification") ||
    desc.includes("sha-256") ||
    desc.includes("attestation")
  ) {
    return "Cryptographic State Oracle";
  }
  if (
    name.includes("geospatial") ||
    name.includes("verifier") ||
    desc.includes("geofenc") ||
    desc.includes("haversine")
  ) {
    return "Geospatial Boundary Verification";
  }
  if (name.includes("jwt") || desc.includes("jwt") || desc.includes("token")) {
    return "Authentication & Token Security";
  }
  if (name.includes("pii") || desc.includes("pii") || desc.includes("mask")) {
    return "Data Privacy & Compliance";
  }
  if (name.includes("rate") || desc.includes("rate limit") || desc.includes("quota")) {
    return "Traffic & Rate Management";
  }
  if (name.includes("escrow") || desc.includes("escrow") || desc.includes("settle")) {
    return "Decentralized Escrow Settlement";
  }
  if (name.includes("scraper") || desc.includes("scrap") || desc.includes("crawl")) {
    return "Web Data & Agent Scraping";
  }
  if (name.includes("reasoning") || name.includes("eval") || desc.includes("reason")) {
    return "AI Evaluation & Logic";
  }
  if (tool.pricing?.costPerCall && tool.pricing.costPerCall > 0) {
    return "Paid Micro-Service";
  }
  return "Autonomous Agent Utility";
}

/**
 * One directory row, set like a phone book: name, dots, price, then what it does.
 */
export function renderToolCard(tool: Tool, baseUrl: string = "/", activeCapability?: string): string {
  const health = deriveReliability(tool);
  const ns = escapeHtml(tool.namespace);
  const checked =
    tool.lastChecked ??
    tool.lastCheckedAt ??
    (health.lastCheckedIso ? new Date(health.lastCheckedIso) : null);
  const [status, badge, label] = {
    high: ["card-healthy", "badge-high", "Operational"],
    degraded: ["card-degraded", "badge-degraded", "Degraded"],
    failing: ["card-failing", "badge-failing", "Failing"],
    unchecked: ["card-unchecked", "badge-unchecked", "Unchecked"],
  }[health.reliability];
  const standing = toolStanding(tool);
  const upgrading = isUpgrading(tool);
  const active = activeCapability?.toLowerCase().trim();
  const caps = (tool.capabilities ?? []).slice(0, 3).map((c) => {
    const selected = active === c.toLowerCase().trim() ? " card-cap-selected" : "";
    return `<a href="${baseUrl}?capability=${encodeURIComponent(c)}" class="card-cap-pill${selected}">${escapeHtml(c)}</a>`;
  });

  return `
    <article class="tool-card item ${status}${upgrading ? " upgrading" : ""}" data-namespace="${ns}" data-job="${toolJob(tool) ?? ""}"${isFree(tool) ? " data-free" : ""}>
      <h3 class="top"><a href="/tool/${ns}">${escapeHtml(toolTitle(tool))}<span class="sr-only"> (${escapeHtml(tool.name)})</span></a>${upgrading ? "" : `<span class="dots"></span><span>${standing === "not-ready" ? "Not ready" : priceLabel(tool)}</span>`}</h3>${upgrading ? `
      <p class="upgrade-band">Upgrading</p>` : ""}
      <p class="card-description">${escapeHtml(toolSummary(tool))}</p>
      <div class="card-caps-row"><span class="reliability-badge ${badge}" title="${escapeHtml(formatTimestamp(checked))}">${label}<span class="sr-only">. Freshness: ${escapeHtml(formatRelativeTime(checked))}</span></span>${caps.join("")}</div>${
        health.reliability === "failing" && health.failureReason
          ? `
      <p class="card-failure-reason">${escapeHtml(health.failureReason)}</p>`
          : ""
      }
    </article>`;
}
