import { type Tool, deriveReliability } from "../types.js";
import { escapeHtml } from "./utils.js";
import { renderWebMcpRuntimeScript } from "./agentDiscovery.js";
import {
  SHARED_DESIGN_SYSTEM_CSS,
  renderPageJson,
  renderSharedNavbar,
  renderSharedFooter,
  renderGoogleAnalyticsHead,
} from "./sharedLayout.js";
import { toolTitle } from "./toolCopy.js";

export interface CapabilitySummary {
  name: string;
  toolCount: number;
  description: string;
  directoryUrl: string;
  tools: Array<{
    namespace: string;
    name: string;
    description: string;
    isFirstParty: boolean;
    pricingModel: string;
    costPerCall: number;
    reliability: string;
    healthStatus: string;
  }>;
}

export const CAPABILITY_DESCRIPTIONS: Record<string, string> = {
  "schema-sanitization": "Input sanitization, HTML/XSS stripping, and structured JSON schema normalization for autonomous workflows.",
  "data-cleaning": "Automated data normalization, whitespace stripping, and structured payload sanitization.",
  "json-normalization": "Deterministic sorting, typing, and schema compliance normalization for agent JSON data.",
  "financial-audit": "Decentralized ledger auditing, balance reconciliation, and compliance checks for on-chain finance.",
  "ledger-verification": "Cryptographic double-entry validation and consensus-backed ledger state verification.",
  "compliance": "Automated regulatory, sanctions, and transaction policy compliance checks for autonomous agents.",
  "verification-oracle": "Fact-checking, cryptographic proof validation, and decentralized consensus verification oracles.",
  "fact-check": "Cross-referenced knowledge assertions and automated factuality verifications for agent reasoning.",
  "state-proof": "Merkle proofs, state-root validation, and cryptographic state transition proofs.",
  "geospatial": "Coordinate validation, spatial boundary checking, and GIS data transformations.",
  "coordinate-validation": "Latitude, longitude, elevation, and geo-fence coordinate geometry verification.",
  "boundary-check": "Polygon containment, regional boundary validation, and exclusion zone verification.",
  "sandbox-execution": "Isolated containerized runtime for safe execution of untrusted autonomous agent code.",
  "code-eval": "Dynamic code evaluation, static AST analysis, and isolated script execution.",
  "secure-runtime": "Ephemeral zero-trust execution sandbox preventing unauthorized system access.",
  "claude-reason": "Deep logical deduction, multi-step problem solving, and complex autonomous reasoning.",
  "deep-inference": "Chain-of-thought analysis, systematic hypothesis testing, and heuristic inference.",
  "logical-analysis": "Formal logic verification, consistency checks, and semantic argument validation.",
  "media-transcoder": "Asset optimization, media format conversion, audio/video encoding, and compression.",
  "format-conversion": "Automated format conversion across standard media, image, and structured data formats.",
  "asset-optimization": "Lossless compression and bandwidth optimization for agent-generated multimedia assets.",
  "agentic-audit": "Autonomous agent trace evaluation, step-by-step reasoning verification, and behavioral auditing.",
  "behavior-trace": "Execution trace capture, tool invocation logging, and behavioral anomaly detection.",
  "agent-eval": "Automated rubric scoring, benchmark evaluation, and performance monitoring for autonomous agents.",
  "validation": "Input data validation and constraint verification against defined schemas.",
  "json-schema": "JSON Schema specification adherence, validation, and metadata generation.",
  "testing": "Automated test execution and synthetic verification workflows.",
  "web-scraping": "Structured web scraping, DOM bloat removal, and clean content extraction for AI agents.",
  "markdown-extraction": "Conversion of target web content into clean, token-optimized Markdown for LLM consumption.",
  "content-cleaning": "Removal of navigation menus, advertisements, cookie banners, and noise from web pages.",
  "token-optimization": "Minification and semantic trimming to maximize LLM context window efficiency.",
  "token-compression": "Deep semantic compression reducing token payloads by 60-80% without losing critical entities or numbers.",
  "semantic-chunking": "Context-preserving text chunking with sentence boundary detection and token budget management for RAG pipelines.",
  "rag-optimization": "Chunk sizing and retrieval-augmented generation structure optimization for maximum embedding precision.",
  "token-budgeting": "Enforcing strict per-chunk token limits and boundary alignment for LLM prompt context windows.",
  "nlp": "Natural language processing utilities including entity extraction, token counting, and text segmentation.",
  "context-optimization": "Algorithmic token budget enforcement and factual salience ranking for LLM prompt context.",
  "semantic-distillation": "High-entropy factual statement extraction and boilerplate removal for long context payloads.",
  "search-engine": "Search engine result page parsing, programmatic querying, and web indexing access.",
  "intent-extraction": "Automated semantic intent categorization across informational, commercial, and transactional search.",
  "json-payload": "Normalized structured JSON payloads designed for autonomous agent consumption.",
  "entity-aggregation": "Extraction, salience ranking, and aggregation of named entities across query topics.",
  "smart-contract": "EVM smart contract interaction, automated bytecode analysis, and ABI encoding.",
  "security-audit": "Automated vulnerability scanning, backdoors discovery, and contract threat detection.",
  "base-network": "Base L2 network RPC operations, gas telemetry, and on-chain verification services.",
  "risk-scoring": "Multi-vector probabilistic risk and safety scoring for decentralized agent operations.",
  "gas-routing": "Dynamic gas price estimation, fee tier calculation, and transaction priority routing.",
  "congestion-analysis": "Block utilization tracking, mempool congestion detection, and rollup overhead monitoring.",
  "fee-optimization": "Algorithmic fee minimization strategies for high-frequency autonomous agent transactions.",
  "code-execution": "Containerized multi-runtime code execution across isolated micro-VM environments.",
  "python-runtime": "Execution environment for Python agent scripts, data processing, and scientific packages.",
  "typescript": "Modern TypeScript and JavaScript engine for dynamic code evaluation and script tasks.",
  "secure-sandbox": "Zero-trust micro-VM sandbox with strict CPU ceilings, memory limits, and egress controls.",
  "github-api": "GitHub REST/GraphQL API integration for repository, PR, and commit automation.",
  "diff-analysis": "Unified git diff and patch parsing, AST change analysis, and semantic code review.",
  "codebase-health": "Automated analysis of repository test coverage, CI posture, license, and maintainability.",
  "executive-summary": "Distilled executive-level briefs synthesizing complex changes into actionable intelligence.",
  "lead-enrichment": "Deep firmographic profiling, revenue modeling, and tech stack intelligence for B2B domains.",
  "firmographics": "Company attributes including employee headcount, funding history, and headquarters location.",
  "crm-automation": "Programmatic payload sync and customer relationship management pipeline automation.",
  "contact-intelligence": "Department leadership identification, email pattern verification, and professional contacts.",
  "stealth-scraping": "Headless cloud scraping with TLS fingerprint rotation and anti-bot mitigation.",
  "anti-bot-bypass": "Autonomous bypass strategies for Cloudflare, DataDome, and anti-scraping fingerprinting.",
  "headless-extraction": "Dynamic single-page application rendering and token-optimized DOM extraction.",
  "omni-bridge": "Cross-chain routing and protocol abstraction for multi-network agent communications.",
  "multi-chain-discovery": "Automated discovery of agent endpoints, tools, and manifests across multiple EVM and L2 networks.",
  "capability-matching": "Semantic and schema-based capability matching pairing autonomous agent intents with verified endpoints.",
  "motion-stream": "Live frame-by-frame video synthesis and asset streaming pipeline for dynamic client UIs.",
  "video-rendering": "Deterministic serverless and headless video compilation engine for AI agents.",
  "frame-optimization": "Lossless image and motion frame compression for web video streaming.",
  "verification-ledger": "On-chain verifiable logging of agent execution events, proofs, and compliance checkpoints.",
  "cryptographic-logging": "SHA-256 and Merkle-tree rooted cryptographic event log generation for agent auditability.",
  "performance-resume": "Immutable on-chain track record recording uptime, success rate, and SLA metrics for autonomous agents.",
  "node-synchronizer": "Real-time peer-to-peer state synchronization across distributed agent registry nodes.",
  "schema-sync": "Bidirectional automated schema drift detection and synchronization for OpenAPI and MCP specs.",
  "cross-chain-manifests": "Multi-network manifest format standardizing agent tool discovery across L2 chains.",
  "render-engine": "Programmatic video compilation and asset rendering pipeline for generative media workflows.",
  "ad-generation": "Automated dynamic creative generation, rendering, and layout adaptation for marketing media.",
  "programmatic-video": "Frame-accurate timeline composition and automated video synthesis via code.",
  "telemetry-gateway": "High-throughput metrics and event ingestion gateway for autonomous agent swarms.",
  "execution-logging": "Structured telemetry and step-level execution capture for autonomous agent tasks.",
  "uptime-verification": "Synthetic heartbeat and cryptographic latency probing ensuring high availability SLAs.",
  "core-registrar": "Authoritative registry controller managing tool onboarding, namespace ownership, and DNS verification.",
  "tool-onboarding": "Automated validation, test invocation, and registry indexing for new agent capabilities.",
  "cryptographic-verification": "Public-key signature validation and EIP-712 manifest authenticity verification.",
  "settlement-gateway": "Low-latency x402 payment settlement gateway on Base L2 facilitating microtransactions.",
  "escrow-release": "Conditional escrow contract execution releasing funds upon verified cryptographic execution proofs.",
  "settlement-reconciliation": "Automated accounting and balance reconciliation for multi-currency micro-settlements.",
  "omni-mesh": "Decentralized peer-to-peer query mesh routing agent queries across resilient distributed nodes.",
  "query-routing": "Cost- and latency-optimized dynamic routing for multi-agent query distribution.",
  "swarm-coordination": "Decentralized orchestration primitives for coordinating multi-agent task swarms.",
  "motion-forge": "High-performance video production studio generating programmatic brand and motion assets.",
  "social-video": "Aspect-ratio-adaptive social video compilation optimized for TikTok, Reels, and YouTube Shorts.",
  "hardware-acceleration": "GPU-accelerated video rendering pipelines delivering real-time frame synthesis.",
  "execution-ledger": "Cryptographically verifiable double-entry log tracking all autonomous agent compute runs.",
  "audit-trail": "Immutable chronological audit logs for regulatory compliance and transaction auditing.",
  "cross-chain-audit": "Multi-chain state auditing validating cross-rollup message integrity and settlements.",
  "nexus-bridge": "Unified multi-protocol hub bridging HTTP, WebSocket, SSE, and Stdio agent communication.",
  "query-aggregation": "Parallel fan-out and reduce query aggregation engine across federated tool registries.",
  "workflow-indexing": "Topological indexing of multi-step agent DAG workflows for dependency resolution.",
  "settlement-audit": "Comprehensive on-chain transaction auditing ensuring accurate micro-settlement accounting.",
  "escrow-audit": "Smart contract escrow balance and release condition compliance auditing.",
  "transaction-verification": "Real-time block confirmation and receipt status verification on EVM networks.",
  "synapse-router": "Neural-inspired adaptive routing engine directing agent intents to lowest-latency tools.",
  "query-distribution": "Distributed load balancing dispersing agent requests across redundant backend clusters.",
  "dynamic-routing": "Real-time latency and health-aware query re-routing for fault-tolerant executions.",
  "motion-engine": "Core motion design runtime rendering React-based programmatic animations and transitions.",
  "composition-optimization": "Dependency tree shaking and asset pre-caching for real-time video compositions.",
  "web-video": "Lightweight browser-compatible MP4/WebM video compilation and streaming delivery.",
  "verification-node": "Dedicated consensus node validating agent task execution proofs and status claims.",
  "proof-synchronization": "Gossip protocol disseminating execution proofs across the decentralized verification network.",
  "audit-logging": "Tamper-evident write-once audit logging capturing all system administrative actions.",
  "matrix-gateway": "High-density cross-protocol routing matrix connecting heterogenous agent networks.",
  "cross-protocol-routing": "Seamless translation and proxying between MCP, REST, GraphQL, and JSON-RPC protocols.",
  "swarm-verification": "Quorum-based multi-agent consensus verification validating task outputs and conclusions.",
  "telemetry-pulse": "Periodic micro-telemetry beacons broadcasting node health, latency, and available capacity.",
  "uptime-auditing": "Continuous independent SLA monitoring verifying advertised tool availability and reliability.",
  "microservice-sync": "Automated service registry sync keeping multi-cloud microservice endpoints up to date.",
  "atlas-sync": "Geospatial and regional topology synchronization for geographically distributed agent clusters.",
  "spatial-indexing": "R-Tree and H3 spatial indexing for location-aware agent services and spatial queries.",
  "geographic-discovery": "Latency-minimized regional endpoint discovery routing queries to the closest physical zone.",
  "motion-pipeline": "Automated asset ingest, scene composition, and video delivery pipeline for content creators.",
  "micro-animations": "High-framerate micro-interaction rendering for agent chat interfaces and responsive UI components.",
  "asset-packaging": "Automated bundling and CDN distribution for agent-generated multimedia assets.",
  "settlement-verify": "Instant cryptographic validation of on-chain micro-settlement receipts and token transfers.",
  "ledger-validation": "Deterministic ledger replay and state verification preventing double-spend and balance drift.",
  "escrow-reconciliation": "Periodic delta auditing between smart contract escrow deposits and authorized releases.",
  "vector-index": "High-dimensional vector indexing enabling sub-millisecond semantic similarity search for tools.",
  "semantic-clustering": "Unsupervised embedding clustering grouping complementary tools into composable workflows.",
  "vector-sync": "Real-time embedding synchronization ensuring vector indexes reflect live registry updates.",
  "telemetry-verifier": "Cryptographic verification of reported execution telemetry, gas usage, and latency metrics.",
  "proof-of-execution": "Zero-knowledge and Merkle-proof verifiable evidence proving accurate tool task execution.",
  "cross-chain-microservices": "Portable microservice definitions executable across heterogeneous blockchain runtimes.",
  "settlement-ledger": "Specialized accounting ledger tracking real-time micro-settlements, fee splits, and payouts.",
  "cryptographic-auditing": "Automated zero-knowledge and signature audit verification for compliance frameworks.",
  "microservice-endpoints": "Standardized health-checked REST and MCP endpoints for autonomous microservices.",
  "json-repair": "Automated recovery and structural syntax repair for truncated or malformed LLM JSON outputs.",
  "syntax-correction": "Deterministic bracket balancing, trailing-comma removal, and key quoting for JSON recovery.",
  "data-recovery": "Structured payload rescue transforming broken text responses into valid parseable JSON.",
  "markdown-distillation": "Stripping HTML comments, boilerplate prompts, and navigation noise from Markdown content.",
  "context-cleaning": "Deterministic cleanup of scraped web text to eliminate token waste before LLM inference.",
  "token-minimization": "Line and whitespace normalization reducing LLM prompt token counts cleanly.",
  "secret-scanning": "Pattern-based credential and API token leak detection across codebases and logs.",
  "credential-security": "Automated detection of exposed cloud keys, private keys, and bearer secrets.",
  "leak-prevention": "Pre-commit and pre-prompt scanning preventing sensitive credentials from leaving safe boundaries.",
};

/**
 * Aggregate all distinct capabilities across indexed tools with tool counts,
 * descriptions, and direct directory links.
 */
export function getCapabilityIndex(tools: Tool[]): CapabilitySummary[] {
  const capMap = new Map<string, CapabilitySummary>();

  for (const tool of tools) {
    if (tool.status === "rejected" || tool.status === "pending") {
      continue;
    }

    const caps =
      tool.capabilities && tool.capabilities.length > 0 ? tool.capabilities : [];

    const health = deriveReliability(tool);
    const isFirstParty = Boolean(
      tool.isFirstParty ??
        tool.developer?.isFirstParty ??
        tool.namespace?.startsWith("net.2xcel.aus"),
    );

    const toolEntry = {
      namespace: tool.namespace,
      name: tool.name,
      description: tool.description || "",
      isFirstParty,
      pricingModel: tool.pricing?.model || "free",
      costPerCall: tool.pricing?.costPerCall ?? 0,
      reliability: health.reliability,
      healthStatus: health.healthStatus,
    };

    for (const rawCap of caps) {
      const cap = rawCap.trim().toLowerCase();
      if (!cap) continue;

      if (!capMap.has(cap)) {
        const desc =
          CAPABILITY_DESCRIPTIONS[cap] ||
          tool.description ||
          `Autonomous agent tools providing ${cap} functionality.`;
        capMap.set(cap, {
          name: cap,
          toolCount: 0,
          description: desc,
          directoryUrl: `/tool?capability=${encodeURIComponent(cap)}`,
          tools: [],
        });
      }

      const summary = capMap.get(cap)!;
      summary.toolCount += 1;
      summary.tools.push(toolEntry);
    }
  }

  return Array.from(capMap.values()).sort((a, b) => {
    if (b.toolCount !== a.toolCount) {
      return b.toolCount - a.toolCount;
    }
    return a.name.localeCompare(b.name);
  });
}

/**
 * Classify functional capability into high-level use-case categories
 * for clean 4-tab filtering in the 3D TumbleDeck.
 */
export function classifyCapabilityGroup(
  name: string,
): "security" | "finance" | "reasoning" {
  const s = name.toLowerCase();
  if (
    s.includes("sanitiz") ||
    s.includes("clean") ||
    s.includes("sandbox") ||
    s.includes("security") ||
    s.includes("eval") ||
    s.includes("runtime") ||
    s.includes("valid") ||
    s.includes("safe") ||
    s.includes("compliance")
  ) {
    return "security";
  }
  if (
    s.includes("audit") ||
    s.includes("ledger") ||
    s.includes("proof") ||
    s.includes("settle") ||
    s.includes("escrow") ||
    s.includes("finance") ||
    s.includes("financial") ||
    s.includes("balance") ||
    s.includes("gas") ||
    s.includes("fee") ||
    s.includes("base") ||
    s.includes("contract")
  ) {
    return "finance";
  }
  return "reasoning";
}

/**
 * Render responsive HTML view for /capabilities page using the UI/UX Pro Max & 21st.dev design system.
 */
export function renderCapabilitiesPage(
  capabilities: CapabilitySummary[],
  totalToolsCount: number,
  baseUrl: string = "https://aipages.tech",
): string {
  const normalizedBase = baseUrl.replace(/\/+$/, "");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "AI Agent Tool Capabilities Directory",
    description:
      "Machine-readable directory of functional capabilities for autonomous AI agent tools.",
    url: `${normalizedBase}/capabilities`,
    numberOfItems: capabilities.length,
    itemListElement: capabilities.map((cap, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: cap.name,
      description: cap.description,
      url: `${normalizedBase}${cap.directoryUrl}`,
    })),
  };
  const jsonLdScript = JSON.stringify(jsonLd, null, 2).replace(/</g, "\\u003c");

  const cardsHtml = capabilities
    .map((cap) => {
      const name = escapeHtml(cap.name);
      const shown = cap.tools.slice(0, 6);
      return `
      <article class="cap cap-card" data-cap="${name}" data-desc="${escapeHtml(cap.description)}">
        <div class="cap-words"><h2><a href="${cap.directoryUrl}">${name}</a></h2><p>${escapeHtml(cap.description)}</p></div>
        <div><span class="cap-count">${cap.toolCount} ${cap.toolCount === 1 ? "tool" : "tools"}</span>${shown
          .map((t) => `<a class="chip" href="/tool/${encodeURIComponent(t.namespace)}">${escapeHtml(toolTitle(t))}<span class="sr-only"> (${escapeHtml(t.name)})</span></a>`)
          .join("")}${cap.tools.length > shown.length ? `<a class="chip" href="${cap.directoryUrl}">+${cap.tools.length - shown.length} more</a>` : ""}<a class="sr-only" href="${cap.directoryUrl}">Browse ${name} Tools &rarr;</a></div>
      </article>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>Tool Capabilities Index - AIPages Agent Tool Registry</title>
  <meta name="description" content="Explore autonomous agent tools by functional capability. Browse sanitized JSON schemas, auditing engines, oracles, sandboxes, and verification tools.">
  <meta name="google-site-verification" content="${escapeHtml(process.env.GOOGLE_SITE_VERIFICATION || "Wp4Wcnw85cBle8X-D5QpKSa1-NvJB44t1bdeXNMDA3E")}">
  <meta property="og:site_name" content="AIPages">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Tool Capabilities Index - AIPages Agent Tool Registry">
  <meta property="og:description" content="Explore autonomous agent tools by functional capability. Browse sanitized JSON schemas, auditing engines, oracles, sandboxes, and verification tools.">
  <meta property="og:url" content="https://aipages.tech/capabilities">
  <meta property="og:image" content="https://aipages.tech/assets/flow/flow-02-core-utilities.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Tool Capabilities Index - AIPages Agent Tool Registry">
  <meta name="twitter:description" content="Explore autonomous agent tools by functional capability. Browse sanitized JSON schemas, auditing engines, oracles, sandboxes, and verification tools.">
  <meta name="twitter:image" content="https://aipages.tech/assets/flow/flow-02-core-utilities.jpg">
  <link rel="canonical" href="https://aipages.tech/capabilities">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml">
  <link rel="alternate" type="text/markdown" title="Capabilities Index (Markdown)" href="/capabilities?format=md">
  <script type="application/ld+json">
${jsonLdScript}
  </script>
  <style>
    ${SHARED_DESIGN_SYSTEM_CSS}
    .cap h2{font-size:clamp(26px,3vw,46px)}
    .cap h2 a:hover{color:var(--amber)}
    .cap .cap-words{display:block}
    .cap-words p{color:var(--muted);margin-top:12px;max-width:52ch}
    .cap-count{width:100%;font-weight:600}
    .cap[hidden]{display:none}
    .empty-state{padding:40px 0;font-size:22px;color:var(--muted)}
    .search{margin-bottom:48px}
  </style>
</head>
<body>
  ${renderSharedNavbar("capabilities")}

  <main class="wrap page">
    <h1>What can agents do here?</h1>
    <p class="lead">AI Agent Tool Capabilities, by the job. ${capabilities.length} Distinct Capabilities across ${totalToolsCount} tools.</p>
    <form class="search" method="GET" action="/tool" toolname="filter_tools_by_capability" tooldescription="Browse and filter autonomous AI agent tools by functional capability taxonomy." data-mcp-action="filter-capabilities">
      <label for="cap-filter" class="sr-only">Filter capabilities</label>
      <input type="text" id="cap-filter" name="capability" toolparamdescription="Functional capability tag to filter tools by (e.g. schema-sanitization, financial-audit, geospatial)" placeholder="Try audit, schema or web" autocomplete="off">
      <button class="btn">Show tools</button>
    </form>
    <div class="cap-grid" id="cap-grid">${cardsHtml}</div>
    <p class="empty-state" id="empty-state" hidden>Nothing matches that. Try audit, schema or code.</p>
  </main>

  ${renderPageJson({
    page: "capabilities",
    as_json: "https://aipages.tech/capabilities?format=json",
    capabilities: capabilities.map((c) => ({ name: c.name, tools: c.tools.map((t) => t.namespace) })),
  })}
  ${renderSharedFooter()}

  <script>
document.getElementById("cap-filter").addEventListener("input",e=>{
  const q=e.target.value.trim().toLowerCase();let left=0;
  document.querySelectorAll(".cap-card").forEach(c=>{c.hidden=!(c.dataset.cap+" "+c.dataset.desc).toLowerCase().includes(q);left+=!c.hidden});
  document.getElementById("empty-state").hidden=left>0;
});
  </script>
  ${renderWebMcpRuntimeScript({ pageType: "capabilities" })}
</body>
</html>`;
}

/**
 * Generate a token-budgeted clean Markdown representation of the Capabilities Index
 * for AI crawlers and agents requesting /capabilities?format=md or Accept: text/markdown.
 */
export function generateCapabilitiesMarkdown(
  capabilities: CapabilitySummary[],
  totalToolsCount: number,
  baseUrl: string = "https://aipages.tech",
): string {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const lines: string[] = [
    "# AIPages Functional Capabilities Index",
    "",
    `> Machine-readable capability taxonomy indexing ${capabilities.length} distinct capabilities across ${totalToolsCount} verified autonomous agent tools.`,
    "",
    "## Capabilities Taxonomy",
    "",
  ];

  for (const cap of capabilities) {
    const toolNames = cap.tools
      .map((t) => `[${t.name}](${normalizedBase}/tool/${t.namespace})`)
      .join(", ");
    lines.push(
      `- **[${cap.name}](${normalizedBase}${cap.directoryUrl})** (${cap.toolCount} ${cap.toolCount === 1 ? "tool" : "tools"}): ${cap.description} Tools: ${toolNames}`,
    );
  }

  lines.push("");
  return lines.join("\n");
}
