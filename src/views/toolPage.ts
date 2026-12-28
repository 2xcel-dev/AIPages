import { CONTACT_EMAIL } from "../config.js";
import { type Tool, deriveReliability } from "../types.js";
import { isHidden, type ToolStore } from "../db.js";
import { TOOL_RESPONSE_SCHEMA } from "../middleware/x402.js";
import { escapeHtml } from "./utils.js";
import { renderWebMcpRuntimeScript } from "./agentDiscovery.js";
import {
  SHARED_DESIGN_SYSTEM_CSS,
  getFlowArtworkForTool,
  renderPageJson,
  renderSharedNavbar,
  renderSharedFooter,
  renderGoogleAnalyticsHead,
} from "./sharedLayout.js";
import { isUpgrading, priceLabel, toolStanding, toolSummary, toolTitle } from "./toolCopy.js";

function formatTimestamp(date: Date | null | undefined): string {
  if (!date) return "None recorded";
  try {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return "None recorded";
    return d.toUTCString();
  } catch {
    return "None recorded";
  }
}

function formatRelativeTime(date: Date | null | undefined): string {
  if (!date) return "";
  try {
    const d = date instanceof Date ? date : new Date(date);
    const ms = Date.now() - d.getTime();
    if (isNaN(ms)) return "";
    const seconds = Math.floor(ms / 1000);
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  } catch {
    return "";
  }
}

export async function findToolBySlug(store: ToolStore, slug: string): Promise<Tool | null> {
  const tool = await lookUpTool(store, slug);
  return tool && !isHidden(tool) ? tool : null;
}

async function lookUpTool(store: ToolStore, slug: string): Promise<Tool | null> {
  if (!slug) return null;

  // 1. Direct namespace lookup
  let tool = await store.getByNamespace(slug);
  if (tool) return tool;

  // 2. URI decoded lookup
  const decoded = decodeURIComponent(slug);
  if (decoded !== slug) {
    tool = await store.getByNamespace(decoded);
    if (tool) return tool;
  }

  // 3. Fallback search through all tools
  const allTools = await store.list();
  const lowerSlug = slug.toLowerCase();

  // Match exact name
  const byName = allTools.find((t) => t.name.toLowerCase() === lowerSlug);
  if (byName) return byName;

  // Match last namespace segment (e.g. "schema-sanitizer" from "net.2xcel.aus.schema-sanitizer")
  const bySuffix = allTools.find((t) => {
    const parts = t.namespace.split(".");
    return parts[parts.length - 1]?.toLowerCase() === lowerSlug;
  });
  if (bySuffix) return bySuffix;

  // Match normalized slug
  const normalizedSlug = lowerSlug.replace(/[^a-z0-9]+/g, "-");
  const byNormalized = allTools.find((t) => {
    const normName = t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const normNs = t.namespace.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return normName === normalizedSlug || normNs === normalizedSlug;
  });
  if (byNormalized) return byNormalized;

  return null;
}

export async function findRelatedTools(
  store: ToolStore,
  tool: Tool,
  limit: number = 3,
): Promise<Tool[]> {
  if (!tool.capabilities || tool.capabilities.length === 0) {
    return [];
  }

  const currentCaps = new Set(
    tool.capabilities.map((c) => c.toLowerCase().trim()),
  );
  const allTools = await store.list();

  const candidates = allTools.filter(
    (t) =>
      t.namespace !== tool.namespace &&
      (!t.status || t.status === "active") &&
      t.capabilities &&
      t.capabilities.length > 0,
  );

  const scored = candidates
    .map((candidate) => {
      const candidateCaps = (candidate.capabilities ?? []).map((c) =>
        c.toLowerCase().trim(),
      );
      const shared = candidateCaps.filter((c) => currentCaps.has(c));
      return {
        tool: candidate,
        sharedCount: shared.length,
      };
    })
    .filter((item) => item.sharedCount > 0);

  scored.sort((a, b) => b.sharedCount - a.sharedCount);

  return scored.slice(0, limit).map((item) => item.tool);
}

export function generateSamplePayload(schema: any): any {
  if (!schema || typeof schema !== "object") {
    return { input: "sample_value" };
  }

  if (schema.properties && typeof schema.properties === "object") {
    const result: Record<string, any> = {};
    for (const [key, prop] of Object.entries(schema.properties as Record<string, any>)) {
      if (!prop || typeof prop !== "object") {
        result[key] = "sample_value";
        continue;
      }
      if (prop.default !== undefined) {
        result[key] = prop.default;
      } else if (prop.example !== undefined) {
        result[key] = prop.example;
      } else if (Array.isArray(prop.enum) && prop.enum.length > 0) {
        result[key] = prop.enum[0];
      } else if (prop.type === "string") {
        const lowerKey = key.toLowerCase();
        if (lowerKey.includes("url")) {
          result[key] = "https://example.com/";
        } else if (lowerKey.includes("query")) {
          result[key] = "sample query";
        } else if (lowerKey.includes("prompt")) {
          result[key] = "Analyze this input for patterns";
        } else if (lowerKey.includes("code")) {
          result[key] = "console.log('hello');";
        } else if (lowerKey.includes("address")) {
          result[key] = "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b";
        } else if (lowerKey.includes("hash")) {
          result[key] = "0x<transaction_hash>";
        } else if (lowerKey.includes("id")) {
          result[key] = "req_12345";
        } else {
          result[key] = `sample_${key}`;
        }
      } else if (prop.type === "number" || prop.type === "integer") {
        result[key] = 1;
      } else if (prop.type === "boolean") {
        result[key] = true;
      } else if (prop.type === "array") {
        if (prop.items && typeof prop.items === "object") {
          if (prop.items.properties) {
            result[key] = [generateSamplePayload(prop.items)];
          } else if (prop.items.type === "string") {
            result[key] = ["sample_value"];
          } else if (prop.items.type === "number" || prop.items.type === "integer") {
            result[key] = [1];
          } else {
            result[key] = [];
          }
        } else {
          result[key] = [];
        }
      } else if (prop.type === "object") {
        if (prop.properties) {
          result[key] = generateSamplePayload(prop);
        } else {
          result[key] = { sample_key: "sample_value" };
        }
      } else {
        result[key] = "sample_value";
      }
    }
    return Object.keys(result).length > 0 ? result : { input: "sample_value" };
  }

  return { input: "sample_value" };
}

export interface RequestExample {
  endpoint: string;
  method: string;
  headers: Record<string, string>;
  body: Record<string, any>;
  bodyJson: string;
  curl: string;
  fetchCode: string;
  rawHttp: string;
  cursorConfig: string;
  claudeConfig: string;
  clineConfig: string;
  claudeCodeCmd: string;
  toolServerName: string;
  authDescription: string;
  isX402: boolean;
  costDisplay: string;
  recipientAddress?: string;
}

export const PRIMARY_TOP_4_NAMESPACES = [
  "net.2xcel.aus.schema-sanitizer",
  "net.2xcel.aus.financial-audit",
  "net.2xcel.aus.verification-oracle",
  "net.2xcel.aus.geospatial-verifier",
];

export function isPrimaryTool(tool: Tool): boolean {
  if (!tool) return false;
  if (PRIMARY_TOP_4_NAMESPACES.includes(tool.namespace)) return true;
  const parts = (tool.namespace || "").split(".");
  const suffix = parts[parts.length - 1]?.toLowerCase();
  return (
    ["schema-sanitizer", "financial-audit", "verification-oracle", "geospatial-verifier"].includes(suffix || "") ||
    ["schema_sanitizer", "financial_audit", "verification_oracle", "geospatial_verifier"].includes((tool.name || "").toLowerCase())
  );
}

export function generateRequestExample(tool: Tool): RequestExample {
  const method = "POST";
  const endpoint = tool.endpointUrl || `https://aipages.tech/tool/${tool.namespace}`;

  let host = "aipages.tech";
  let path = `/tool/${tool.namespace}`;
  try {
    const parsed = new URL(endpoint);
    host = parsed.host;
    path = parsed.pathname + parsed.search;
  } catch {
    // fallback
  }

  const isX402 = Boolean(
    tool.pricing?.model !== "free" &&
    (tool.pricing?.costPerCall === undefined || tool.pricing.costPerCall > 0) &&
    (tool.isFirstParty ||
      tool.pricing?.model === "paid" ||
      (tool.authentication && /x402|x-payment-receipt/i.test(tool.authentication)))
  );

  const costDisplay = tool.pricing?.model === "free"
    ? "Free ($0.00)"
    : `$${tool.pricing?.costPerCall ?? 0.25} USDC`;

  const recipientAddress = tool.developer?.address || "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  let authDescription = "No authentication required (Public free endpoint)";

  if (isX402) {
    headers["x-payment-receipt"] = "<BASE_USDC_PAYMENT_RECEIPT>";
    authDescription = `x402 Payment Protocol - Requires ${costDisplay} on Base Mainnet (Chain ID 8453) to recipient ${recipientAddress}. Include your settled Base ERC-20 payment receipt in the 'x-payment-receipt' header (or 'X-Payment' tx hash).`;
  } else if (tool.authentication) {
    if (/bearer|token|apikey|key/i.test(tool.authentication)) {
      headers["Authorization"] = "Bearer <API_KEY>";
    }
    authDescription = tool.authentication;
  }

  const sampleBody = generateSamplePayload(tool.schema);
  const bodyJson = JSON.stringify(sampleBody, null, 2);

  // Generate cURL
  const headerLines = Object.entries(headers)
    .map(([k, v]) => `  -H "${k}: ${v}" \\`)
    .join("\n");
  const curl = `curl -X ${method} "${endpoint}" \\\n${headerLines}\n  -d '${bodyJson}'`;

  // Generate raw HTTP
  const rawHeaders = Object.entries(headers)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
  const rawHttp = `${method} ${path} HTTP/1.1\nHost: ${host}\n${rawHeaders}\n\n${bodyJson}`;

  // Generate JavaScript fetch code
  const fetchHeadersObj = JSON.stringify(headers, null, 4)
    .split("\n")
    .map((line, idx) => (idx === 0 ? line : `  ${line}`))
    .join("\n");
  const fetchBodyStr = bodyJson
    .split("\n")
    .map((line, idx) => (idx === 0 ? line : `    ${line}`))
    .join("\n");

  const fetchCode = `// Invoke ${tool.name} with autonomous agent authorization
const response = await fetch("${endpoint}", {
  method: "${method}",
  headers: ${fetchHeadersObj},
  body: JSON.stringify(${fetchBodyStr})
});

if (!response.ok) {
  if (response.status === 402) {
    console.error("402 Payment Required: Settled Base USDC payment receipt required.");
  }
  throw new Error(\`HTTP error! status: \${response.status}\`);
}

const data = await response.json();
console.log("Tool execution result:", data);`;

  // Generate AI Agent Client Configurations (Cursor, Claude Desktop, Cline)
  const toolServerName = (tool.name || "tool").replace(/_/g, "-").replace(/[^a-zA-Z0-9-]/g, "-").toLowerCase();
  const mcpServerEntry = {
    command: "npx",
    args: ["-y", "@aipages/mcp"],
    env: {
      AIPAGES_BASE_URL: "https://aipages.tech",
    },
  };

  const cursorConfig = JSON.stringify({
    mcpServers: {
      [`aus-${toolServerName}`]: mcpServerEntry,
    },
  }, null, 2);

  const claudeConfig = JSON.stringify({
    mcpServers: {
      [`aus-${toolServerName}`]: mcpServerEntry,
    },
  }, null, 2);

  const clineConfig = JSON.stringify({
    mcpServers: {
      [`aus-${toolServerName}`]: {
        ...mcpServerEntry,
        disabled: false,
        autoApprove: [],
      },
    },
  }, null, 2);

  const claudeCodeCmd = `claude mcp add aipages -- npx -y @aipages/mcp`;

  return {
    endpoint,
    method,
    headers,
    body: sampleBody,
    bodyJson,
    curl,
    fetchCode,
    rawHttp,
    cursorConfig,
    claudeConfig,
    clineConfig,
    claudeCodeCmd,
    toolServerName,
    authDescription,
    isX402,
    costDisplay,
    recipientAddress,
  };
}

/**
 * Generate Schema.org JSON-LD structured data for a tool detail page.
 * Uses existing listing fields (name, description, url, capabilities, pricing,
 * authentication, and reliability context).
 * Adheres strictly to the anti-falsification rule (never invents claims; unchecked health remains unchecked)
 * and never exposes private keys or credentials.
 */
export function generateToolJsonLd(tool: Tool): Record<string, unknown> {
  const health = deriveReliability(tool);
  const isFirstParty = Boolean(
    tool.isFirstParty ??
    tool.developer?.isFirstParty ??
    tool.namespace?.startsWith("net.2xcel.aus")
  );
  const isTop4 = isPrimaryTool(tool);

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: tool.name,
    identifier: tool.namespace,
    description: tool.description || "",
    applicationCategory: "AutonomousAgentTool",
    operatingSystem: "Any",
    url: `https://aipages.tech/tool/${encodeURIComponent(tool.namespace)}`,
  };

  if (tool.endpointUrl) {
    jsonLd.installUrl = tool.endpointUrl;
  }

  if (tool.capabilities && Array.isArray(tool.capabilities) && tool.capabilities.length > 0) {
    jsonLd.keywords = tool.capabilities.join(", ");
    jsonLd.featureList = tool.capabilities;
  }

  // Developer / Provider info
  const providerName = tool.developer?.name || (isFirstParty ? "2xcel" : undefined);
  if (providerName) {
    jsonLd.provider = {
      "@type": "Organization",
      name: providerName,
      ...(tool.developer?.address ? { identifier: tool.developer.address } : {}),
    };
  }

  // Pricing / Offers
  if (tool.pricing) {
    const isFree = tool.pricing.model === "free" || tool.pricing.costPerCall === 0;
    const priceVal = tool.pricing.costPerCall !== undefined && tool.pricing.costPerCall !== null
      ? String(tool.pricing.costPerCall)
      : (isFree ? "0" : undefined);

    jsonLd.offers = {
      "@type": "Offer",
      price: priceVal ?? "0",
      priceCurrency: "USDC",
      description: `${tool.pricing.model || (isFree ? "free" : "paid")} pricing (${priceVal ?? "0"} USDC per call)`,
    };
  } else {
    jsonLd.offers = {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      description: "Free",
    };
  }

  // Additional technical properties (Authentication, Connection, Rate Limit, Reliability)
  const additionalProperties: Array<{ "@type": string; name: string; value: string | number }> = [];

  if (tool.connectionType) {
    additionalProperties.push({
      "@type": "PropertyValue",
      name: "connectionType",
      value: tool.connectionType,
    });
  }

  if (tool.authentication) {
    let safeAuth = typeof tool.authentication === "string" ? tool.authentication : JSON.stringify(tool.authentication);
    safeAuth = safeAuth.replace(/0x[a-fA-F0-9]{64}/g, "[REDACTED]");
    additionalProperties.push({
      "@type": "PropertyValue",
      name: "authentication",
      value: safeAuth,
    });
  } else {
    additionalProperties.push({
      "@type": "PropertyValue",
      name: "authentication",
      value: "none",
    });
  }

  if (tool.rateLimit) {
    additionalProperties.push({
      "@type": "PropertyValue",
      name: "rateLimit",
      value: typeof tool.rateLimit === "string" ? tool.rateLimit : JSON.stringify(tool.rateLimit),
    });
  }

  // Reliability Context - strictly adheres to anti-falsification
  additionalProperties.push({
    "@type": "PropertyValue",
    name: "reliabilityStatus",
    value: health.reliability,
  });

  additionalProperties.push({
    "@type": "PropertyValue",
    name: "healthStatus",
    value: health.healthStatus,
  });

  if (health.lastCheckedIso) {
    additionalProperties.push({
      "@type": "PropertyValue",
      name: "lastChecked",
      value: health.lastCheckedIso,
    });
  }

  if (health.failureReason) {
    additionalProperties.push({
      "@type": "PropertyValue",
      name: "failureReason",
      value: health.failureReason,
    });
  }

  if (additionalProperties.length > 0) {
    jsonLd.additionalProperty = additionalProperties;
  }

  return jsonLd;
}

import {
  renderQuickInstallWidget,
  renderStickyMcpDock,
} from "./components/installDock.js";

export {
  renderQuickInstallWidget,
  renderStickyMcpDock,
};

export function renderToolPage(tool: Tool, relatedTools: Tool[] = []): string {
  const health = deriveReliability(tool);
  const jsonLd = generateToolJsonLd(tool);
  const jsonLdScript = JSON.stringify(jsonLd, null, 2).replace(/</g, "\\u003c");
  const escapedName = escapeHtml(tool.name);
  const escapedNamespace = escapeHtml(tool.namespace);
  const escapedDescription = escapeHtml(tool.description || "No description provided.");
  const escapedEndpoint = tool.endpointUrl ? escapeHtml(tool.endpointUrl) : null;
  const connectionType = escapeHtml(tool.connectionType || "http");
  const pricingModel = tool.pricing?.model || "free";
  const costPerCall = tool.pricing?.costPerCall ?? 0;
  const devAddress = tool.developer?.address ? escapeHtml(tool.developer.address) : null;
  const updatedAtFormatted = formatTimestamp(tool.updatedAt);
  const schemaJson = tool.schema ? escapeHtml(JSON.stringify(tool.schema, null, 2)) : null;
  const requestExample = generateRequestExample(tool);

  const isFirstParty = Boolean(
    tool.isFirstParty ??
    tool.developer?.isFirstParty ??
    tool.namespace?.startsWith("net.2xcel.aus")
  );
  const isTop4 = isPrimaryTool(tool);

  // Health & Reliability classification
  const isHealthy = health.reliability === "high";
  const isDegraded = health.reliability === "degraded";
  const isFailing = health.reliability === "failing" || health.healthStatus === "inactive";
  const isUnchecked = !isHealthy && !isDegraded && !isFailing;

  let statusBadgeHtml = "";
  let statusClass = "";
  let statusTitle = "";
  let statusSummary = "";

  if (isHealthy) {
    statusClass = "status-healthy";
    statusTitle = "Operational (Healthy)";
    statusBadgeHtml = `<span class="badge badge-healthy"><span class="pulse-dot"></span> Operational</span>`;
    statusSummary = "Endpoint is responding normally to automated reachability probes.";
  } else if (isDegraded) {
    statusClass = "status-degraded";
    statusTitle = "Degraded (Stale Probe)";
    statusBadgeHtml = `<span class="badge badge-degraded"><span class="pulse-dot"></span> Degraded (Stale)</span>`;
    statusSummary = "Endpoint was reachable on last probe, but no check has occurred in over 24 hours.";
  } else if (isFailing) {
    statusClass = "status-failing";
    statusTitle = "Failing (Endpoint Unreachable)";
    statusBadgeHtml = `<span class="badge badge-failing"><span class="pulse-dot"></span> Failing</span>`;
    statusSummary = "Endpoint failed to respond or returned an error status code during the most recent check.";
  } else {
    statusClass = "status-unchecked";
    statusTitle = "Not Yet Checked";
    statusBadgeHtml = `<span class="badge badge-unchecked"><span class="pulse-dot"></span> Not Yet Checked</span>`;
    statusSummary = "No automated liveness probe has been recorded for this endpoint yet.";
  }

  const lastCheckedDate = tool.lastChecked ?? tool.lastCheckedAt ?? (health.lastCheckedIso ? new Date(health.lastCheckedIso) : null);
  const lastCheckedFormatted = formatTimestamp(lastCheckedDate);
  const relativeTime = formatRelativeTime(lastCheckedDate);
  const lastCheckedDisplay = relativeTime ? `${lastCheckedFormatted} (${relativeTime})` : lastCheckedFormatted;
  const canonicalToolUrl = `https://aipages.tech/tool/${encodeURIComponent(tool.namespace)}`;
  const markdownToolUrl = `/tool/${encodeURIComponent(tool.namespace)}.md`;

  const aeoGraphSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "HowTo",
        name: `How to integrate and invoke ${tool.name} (${tool.namespace}) in autonomous AI agents`,
        description: `Step-by-step instructions to connect ${tool.name} via Model Context Protocol (MCP) in Cursor or Claude Desktop, or invoke directly over HTTP with Base Mainnet x402 settlement.`,
        step: [
          {
            "@type": "HowToStep",
            position: 1,
            name: "Configure MCP Server or HTTP Endpoint",
            text: `Add the ${tool.namespace} MCP server entry to .cursor/mcp.json or claude_desktop_config.json, or target POST ${requestExample.endpoint}.`,
          },
          {
            "@type": "HowToStep",
            position: 2,
            name: "Validate Request Payload Against JSON Schema",
            text: `Format your JSON request body matching the required properties: ${(tool.schema?.required || []).join(", ") || "see JSON Schema"}.`,
          },
          {
            "@type": "HowToStep",
            position: 3,
            name: "Send the Request and Pay if Asked",
            text: requestExample.isX402
              ? `Send the request to get a 402 answer with the price (${requestExample.costDisplay}), then repeat it with a signed x402 payment in 'PAYMENT-SIGNATURE' or a settled Base Mainnet (Chain ID 8453) USDC transaction hash in 'x-payment-receipt'.`
              : "Send a POST request with Content-Type: application/json (free public endpoint, no payment required).",
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: `What does ${tool.name} (${tool.namespace}) do?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `${tool.description || tool.name} Capabilities: ${(tool.capabilities || []).join(", ") || "general agent utility"}.`,
            },
          },
          {
            "@type": "Question",
            name: `How much does ${tool.name} cost to execute and what payment protocol does it use?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: requestExample.authDescription,
            },
          },
          {
            "@type": "Question",
            name: `Can I test ${tool.name} without paying on-chain fees first?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: requestExample.isX402
                ? `No. This is a paid tool. You can read GET /tool/${tool.namespace}.md for free, and you are only charged when the tool works.`
                : `Yes. This tool is free. Send POST /tool/${tool.namespace} with a JSON body, or read GET /tool/${tool.namespace}.md for the Markdown specification.`,
            },
          },
        ],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: "https://aipages.tech",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Tools",
            item: "https://aipages.tech/tool",
          },
          {
            "@type": "ListItem",
            position: 3,
            name: tool.name,
            item: canonicalToolUrl,
          },
        ],
      },
    ],
  };
  const aeoGraphScript = JSON.stringify(aeoGraphSchema, null, 2).replace(/</g, "\\u003c");
  const humanTitle = escapeHtml(toolTitle(tool));
  const standing = toolStanding(tool);
  const plainSummary = escapeHtml(toolSummary(tool));
  const flowArtwork = getFlowArtworkForTool(tool.name) || getFlowArtworkForTool(tool.namespace);

  const isFreeTool = tool.pricing?.model === "free";
  const toolCostNumber = tool.pricing?.costPerCall !== undefined ? tool.pricing.costPerCall : (isFreeTool ? 0 : 0.25);
  const toolCostAtomic = Math.round(toolCostNumber * 1_000_000);
  const invokeEndpoint = `https://aipages.tech/api/invoke/${tool.namespace}`;
  const directEndpoint = `https://aipages.tech/tool/${tool.namespace}`;

  const x402Spec = {
    x402Version: 2,
    protocol: "x402",
    resource: {
      url: invokeEndpoint,
      directUrl: directEndpoint,
      description: tool.description || `${tool.name} API`,
      mimeType: "application/json",
      method: "POST",
    },
    accepts: isFreeTool
      ? []
      : [
          {
            scheme: "exact",
            network: "eip155:8453",
            asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
            amount: String(toolCostAtomic),
            amountAtomic: toolCostAtomic,
            price_atomic: toolCostAtomic,
            price_usdc: toolCostNumber.toFixed(2),
            payTo: tool.developer?.address || "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b",
            maxTimeoutSeconds: 60,
            extra: {
              name: "USD Coin",
              version: "2",
              token: "USDC",
              decimals: 6,
              priceUsdc: `$${toolCostNumber.toFixed(2)} USDC`,
            },
          },
        ],
    mcp: {
      server: "aipages",
      tool: tool.name,
      namespace: tool.namespace,
      installCommand: "npx @aipages/mcp",
      cursorConfig: {
        mcpServers: {
          [tool.name]: {
            command: "npx",
            args: ["-y", "@aipages/mcp", "--tool", tool.namespace],
          },
        },
      },
      claudeCodeCommand: `claude mcp add ${tool.name} -- npx -y @aipages/mcp --tool ${tool.namespace}`,
    },
    schema: {
      input: tool.schema || { type: "object" },
      output: TOOL_RESPONSE_SCHEMA,
    },
    extensions: {
      bazaar: {
        discoverable: true,
        name: tool.name,
        description: (tool.description || `${tool.name} API`).slice(0, 480),
        category: tool.capabilities?.[0] || "tools",
        tags: tool.capabilities || [],
        owner_url: "https://aipages.tech",
        owner_contact: CONTACT_EMAIL,
      },
    },
  };
  const x402JsonScript = JSON.stringify(x402Spec, null, 2).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>${escapedName} - AIPages Agent Tool Registry</title>
  <meta name="description" content="${escapedDescription}">
  <meta name="google-site-verification" content="${escapeHtml(process.env.GOOGLE_SITE_VERIFICATION || "Wp4Wcnw85cBle8X-D5QpKSa1-NvJB44t1bdeXNMDA3E")}">
  <meta property="og:site_name" content="AIPages">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${escapedName} - Autonomous Agent Tool &amp; MCP Specification">
  <meta property="og:description" content="${escapedDescription}">
  <meta property="og:url" content="${canonicalToolUrl}">
  <meta property="og:image" content="https://aipages.tech${flowArtwork || '/assets/flow/flow-01-hero-marketplace.jpg'}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapedName} - Autonomous Agent Tool">
  <meta name="twitter:description" content="${escapedDescription}">
  <meta name="twitter:image" content="https://aipages.tech${flowArtwork || '/assets/flow/flow-01-hero-marketplace.jpg'}">
  <link rel="canonical" href="${canonicalToolUrl}">
  <link rel="alternate" type="text/markdown" title="${escapedName} Markdown Specification" href="${markdownToolUrl}">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml">
  <script type="application/ld+json">
${jsonLdScript}
  </script>
  ${standing === "not-ready" ? "" : `<script type="application/ld+json" id="aeo-howto-faq-schema">
${aeoGraphScript}
  </script>
  <script type="application/x402+json" id="x402-specification">
${x402JsonScript}
  </script>`}
  <style>
    ${SHARED_DESIGN_SYSTEM_CSS}
    .container{padding:clamp(120px,16vh,170px) var(--pad) 90px;max-width:1600px;margin-inline:auto}
    .tool-title{font-size:clamp(46px,7.4vw,132px)}
    .tool-head .lead{margin:20px 0 0;color:var(--paper)}
    .tool-description{color:var(--muted);max-width:68ch;margin-top:26px}
    .hero-tags{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin-top:22px;color:var(--muted);font-size:15px}
    .namespace-tag{font-family:var(--mono);overflow-wrap:anywhere}
    .hero .acts{margin-top:34px;align-items:center}
    .upgrade-banner{background:var(--amber);color:#1B1206;border-radius:18px;padding:22px 28px;margin-bottom:36px;font-size:19px}.upgrade-banner strong{display:block;font-size:24px}.upgrade-banner a{color:inherit}
    .notice{background:var(--ink2);border-radius:18px;padding:28px;margin-top:40px;font-size:19px;max-width:760px}

    .btn.btn-sm{min-height:42px;padding:0 16px;font-size:15px;box-shadow:0 4px 0 #8A5200}
    .btn.btn-sm:active{transform:translateY(4px);box-shadow:none}
    .btn.btn-copied{background:var(--healthy)}
    .btn-ghost,.btn.btn-ghost,.link-subtle,.btn-link{border:0;background:none;box-shadow:none;padding:8px 0;min-height:0;color:var(--paper);font-size:15px;font-weight:600;text-decoration:underline;text-underline-offset:4px;cursor:pointer}
    .btn-ghost:hover,.link-subtle:hover,.btn-link:hover{color:var(--amber);background:none}

    .badge{display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:600;color:var(--muted)}
    .pulse-dot{width:9px;height:9px;border-radius:50%;border:1.5px solid var(--muted)}
    .badge-healthy .pulse-dot{background:var(--healthy);border-color:var(--healthy)}
    .badge-degraded .pulse-dot{background:var(--degraded);border-color:var(--degraded)}
    .badge-failing .pulse-dot{background:var(--failing);border-color:var(--failing)}
    .badge-paid{color:var(--amber)}.badge-free{color:var(--healthy)}

    .container>.card,.container>.grid-layout,.mcp-quick-install-widget{margin-top:clamp(64px,9vh,100px)}
    .card-header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px 24px;margin-bottom:18px}
    .card-title{font-size:clamp(30px,3.6vw,56px)}
    .grid-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:48px clamp(32px,5vw,80px);align-items:start}
    .grid-layout .card-title{font-size:clamp(28px,2.8vw,42px)}
    .card p{max-width:68ch}
    .card pre,.mcp-code-preview pre,.cursor-modal-body pre{font:500 15px/1.65 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere}
    .card>pre,.code-tab-panel pre,.grid-layout pre{background:var(--ink2);border-radius:14px;padding:22px;max-height:460px;overflow:auto}

    .mcp-widget-badge svg,.mcp-tab-pill svg,.mcp-code-preview svg,.mcp-instruction-hint svg,.btn-mcp-copy svg,.agent-modal-tab-btn svg,.cursor-icon-box{display:none}
    .mcp-widget-badge{font-size:clamp(30px,3.6vw,56px);font-weight:800;letter-spacing:-.045em;line-height:1}
    .mcp-widget-subtitle{display:block;color:var(--muted);margin:14px 0 24px}
    .mcp-client-tabs,.code-tabs-nav,.agent-modal-tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
    .mcp-tab-pill,.code-tab-btn,.agent-modal-tab-btn,.preset-pill{min-height:42px;padding:0 16px;border:1px solid var(--line);border-radius:10px;background:none;font-size:15px;font-weight:600;cursor:pointer}
    .mcp-tab-pill:hover,.code-tab-btn:hover,.agent-modal-tab-btn:hover,.preset-pill:hover{border-color:var(--amber)}
    .mcp-tab-pill.active,.code-tab-btn.active,.agent-modal-tab-btn.active{background:var(--paper);border-color:var(--paper);color:var(--ink)}
    .mcp-snippet-display{background:var(--ink2);border-radius:18px;padding:24px;display:flex;flex-wrap:wrap;gap:20px;align-items:end;justify-content:space-between}
    .mcp-code-preview{flex:1 1 320px;min-width:0;max-height:360px;overflow:auto}
    .mcp-widget-footer{display:flex;flex-wrap:wrap;gap:8px 24px;justify-content:space-between;align-items:center;margin-top:14px;color:var(--muted);font-size:15px}
    .mcp-widget-links{display:flex;gap:18px;align-items:center}.dot-sep{display:none}

    .playground-presets{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:18px}
    .playground-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;margin-top:24px}
    .playground-panel{border-radius:18px;padding:24px;min-width:0;background:var(--ink2)}
    form.playground-panel{background:var(--paper);color:var(--ink)}
    .playground-panel-header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px 16px;font-weight:700;margin-bottom:14px}
    .panel-badge{font-family:var(--mono);font-size:15px}
    .playground-textarea{width:100%;min-height:260px;border:0;background:none;resize:vertical;font:500 15px/1.65 var(--mono)}
    .playground-response-wrapper pre{white-space:pre-wrap;overflow:auto;max-height:460px;font-size:15px;line-height:1.65}
    .playground-input-label{display:block;font-weight:600;margin:16px 0 8px}
    .playground-input{width:100%;border:2px solid #000;border-radius:12px;background:#fff;padding:13px 16px;font-family:var(--mono);font-size:15px}
    .playground-hint{font-size:15px;margin-top:10px;color:#5C4E33}
    .playground-actions{display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin-top:20px}
    .playground-status-pill{align-items:center;border-radius:8px;padding:6px 12px;font-weight:700;font-size:15px;background:var(--ink);color:var(--paper)}
    .playground-status-pill.status-200{background:#7EE2A8;color:#06200F}
    .playground-status-pill.status-402{background:var(--yellow);color:var(--ink)}
    .playground-status-pill.status-err{background:#B3261E;color:#fff}

    .auth-notice-box{color:var(--muted);margin-bottom:24px;max-width:78ch}
    .auth-notice-header svg{display:none}.auth-notice-header{color:var(--paper)}
    .auth-notice-meta{display:flex;flex-wrap:wrap;gap:6px 24px;margin-top:12px;font-size:15px;overflow-wrap:anywhere}
    .meta-row{display:grid;grid-template-columns:minmax(0,.7fr) minmax(0,1.3fr);gap:16px;padding:12px 0;border-top:1px solid var(--line)}
    .meta-label{color:var(--muted)}.meta-value{overflow-wrap:anywhere}
    .meta-value a{text-decoration:underline;text-underline-offset:4px}
    .reliability-summary{margin-bottom:20px}.reliability-summary-title{font-weight:700;font-size:20px}.reliability-summary-desc{color:var(--muted)}
    .failure-box{color:var(--failing);margin-top:16px}.failure-box svg{display:none}.failure-box-header{font-weight:700}
    .scope-disclaimer{color:var(--muted);font-size:15px;margin-top:18px}

    .related-tools-grid{column-gap:72px;columns:2 480px}
    .related-tool-card .top a{text-decoration:none}
    .related-tool-caps{display:flex;flex-wrap:wrap;gap:2px 14px;font-size:14px;color:var(--muted);margin-top:6px}
    .cap-shared{color:var(--amber)}

    .cursor-modal-backdrop{position:fixed;inset:0;z-index:90;background:#000b;align-items:center;justify-content:center;padding:20px}
    .cursor-modal-card{background:var(--ink2);border-radius:18px;padding:24px;width:min(760px,100%);max-height:90vh;overflow:auto}
    .cursor-modal-header{display:flex;justify-content:space-between;align-items:start;gap:16px;margin-bottom:20px}
    .cursor-modal-header h3{font-size:28px!important}
    .btn-close-modal{border:0;background:none;font-size:32px;line-height:1;cursor:pointer;min-width:44px;min-height:44px}
    .client-path-tag{display:block;font-family:var(--mono);font-size:15px;overflow-wrap:anywhere}
    .cursor-modal-body .btn-copy{position:static!important;margin-top:16px}

    .mcp-sticky-dock{position:fixed;z-index:60;bottom:18px;left:50%;transform:translate(-50%,160%);visibility:hidden;transition:transform .25s,visibility .25s;background:var(--paper);color:var(--ink);border-radius:16px;padding:10px 12px 14px 20px;box-shadow:0 12px 40px #000a;max-width:calc(100% - 24px)}
    .mcp-sticky-dock.visible{transform:translate(-50%,0);visibility:visible}
    .mcp-dock-content,.mcp-dock-actions{display:flex;align-items:center;gap:12px}
    .mcp-dock-title{font-weight:700}.mcp-dock-tag,.mcp-dock-pulse,.btn-dock-client svg{display:none}
    .btn.btn-dock-close{background:none;border:0;box-shadow:none;padding:0 8px;color:var(--ink)}
    .agent-toast{position:fixed;z-index:95;top:84px;left:50%;transform:translateX(-50%);background:var(--healthy);color:#06200F;border-radius:12px;padding:12px 20px;font-weight:700;opacity:0;pointer-events:none;transition:opacity .2s}
    .agent-toast.visible{opacity:1}
    @media(max-width:820px){
      .grid-layout,.playground-grid{grid-template-columns:minmax(0,1fr)}
      .mcp-dock-info,#dock-btn-cursor{display:none}
      .meta-row{grid-template-columns:minmax(0,1fr);gap:2px}
    }
    @media(prefers-reduced-motion:reduce){.mcp-sticky-dock,.agent-toast{transition:none}}
  </style>
</head>
<body>
  ${renderSharedNavbar("tool")}

  <main class="container">
    <div class="hero" style="padding-block:0">
      ${
        isUpgrading(tool)
          ? `<div class="upgrade-banner" role="status"><strong>We're upgrading this tool</strong> It's switched off while we rebuild it to give better results. You can't use it or pay for it until it's back. <a class="textlink" href="/tool">See the tools that work today</a></div>`
          : ""
      }
      <div class="tool-head">
        <div>
          <h1 class="tool-title">${humanTitle}</h1>
          <p class="lead">${plainSummary}</p>
        </div>
        <div class="price">${standing === "not-ready" ? "" : priceLabel(tool)}</div>
      </div>
      <div class="hero-tags">
        <span class="namespace-tag">${escapedNamespace}</span>
        ${statusBadgeHtml}
        <span>${standing === "ours" ? "Run by AIPages" : standing === "other" ? "Listed by someone else" : isUpgrading(tool) ? "Being upgraded" : "Not ready yet"}</span>
      </div>
      ${standing !== "not-ready" && tool.description && tool.description !== toolSummary(tool) ? `<p class="tool-description">${escapedDescription}</p>` : ""}
      ${
        isUpgrading(tool)
          ? ""
          : standing === "not-ready"
          ? `<p class="notice">We're still working on this one, so it can't be used or paid for yet. <a class="textlink" href="/tool">See the tools that work today</a></p>`
          : `<div class="acts">
        <a href="#test-console" class="btn">${requestExample.isX402 ? "See the price check" : "Try it free"}</a>
        <button type="button" class="btn alt" onclick="openAgentModal('claudecode')">Add to your AI app</button>
        ${requestExample.isX402 ? `<a class="textlink" href="/faq#wallets">Need a wallet?</a>` : ""}
      </div>`
      }
    </div>

    ${standing === "not-ready" ? "" : `
    ${renderQuickInstallWidget(tool, requestExample, isTop4)}

    <!-- Interactive Live Test Console (SURFACED FRONT-AND-CENTER) -->
    <section class="card full-width playground-card" id="test-console" aria-label="Interactive Test Console">
      <div class="card-header">
        <div style="display: flex; align-items: center; gap: 8px;">
          <h2 class="card-title">
            Interactive Test Console
          </h2>
        </div>
        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
          <button type="button" class="btn-ghost" onclick="resetPlaygroundPayload()">Reset Sample</button>
          <button type="button" class="btn-ghost" onclick="formatPlaygroundPayload()">Format JSON</button>
        </div>
      </div>

      <p class="lead">
        ${
          requestExample.isX402
            ? `Send a request to <code>POST /tool/${escapedNamespace}</code>. Without a payment you get the price and payment details back, and nothing is charged.`
            : `This tool is free. Edit the request and run it for real against <code>POST /tool/${escapedNamespace}</code>.`
        }
      </p>

      ${
        tool.namespace === "net.2xcel.aus.browser-stealth" || tool.namespace === "net.2xcel.aus.parse-markdown"
          ? `<div class="playground-presets">
        <span class="presets-label">Preset Payloads:</span>
        <button type="button" class="preset-pill" onclick="loadPresetPayload('hackernews')">Hacker News (Markdown)</button>
        <button type="button" class="preset-pill" onclick="loadPresetPayload('example')">Example Domain</button>
        <button type="button" class="preset-pill" onclick="loadPresetPayload('jsonmode')">JSON Mode</button>
      </div>`
          : ""
      }

      <div class="playground-grid">
        <!-- Request Editor Column -->
        <form id="playground-form" class="playground-panel" method="POST" action="/tool/${escapedNamespace}${requestExample.isX402 ? "" : "?test=true"}" toolname="execute_tool_${tool.name.replace(/[^a-zA-Z0-9_-]/g, "_")}" tooldescription="Execute or test ${escapedName} (${escapedNamespace}) with a JSON payload over HTTP. Paid tools answer 402 with Base USDC x402 terms until a payment is attached." onsubmit="event.preventDefault(); executePlaygroundTool('${escapedNamespace}');" data-mcp-action="invoke-tool" data-mcp-namespace="${escapedNamespace}" data-mcp-method="POST" data-mcp-endpoint="/tool/${escapedNamespace}">
          <div class="playground-panel-header">
            <label for="playground-payload" style="cursor: pointer;">Request Payload (JSON)</label>
            <span class="panel-badge">POST</span>
          </div>
          <div class="playground-editor-wrapper">
            <textarea id="playground-payload" name="payload" class="playground-textarea" aria-label="Request Payload (JSON)" toolparamdescription="JSON object matching the tool input schema" spellcheck="false" rows="10">${escapeHtml(requestExample.bodyJson)}</textarea>
          </div>

          ${
            requestExample.isX402
              ? `
          <div class="playground-auth-group" id="playground-auth-group">
            <label for="playground-payment-header" class="playground-input-label">
              x-payment-receipt Header <span style="color: var(--text-dim); font-size: 1.08rem;">(Base USDC tx receipt)</span>
            </label>
            <input type="text" id="playground-payment-header" name="x-payment-receipt" class="playground-input" toolparamdescription="Optional Base Mainnet 0x transaction receipt hash for HTTP 402 production settlement" placeholder="0x..." />
            <p id="playground-mode-hint" class="playground-hint">Leave this blank to see the 402 answer an agent gets first.</p>
          </div>
          `
              : `
          <p class="playground-hint">No account, key or payment needed.</p>
          `
          }

          <div class="playground-actions">
            <button type="submit" id="btn-execute-playground" class="btn" data-mcp-trigger="invoke-tool" onclick="event.preventDefault(); executePlaygroundTool('${escapedNamespace}')">
              <span class="btn-label">${requestExample.isX402 ? "Send request" : "Run it free"}</span>
            </button>
            <span id="playground-status-pill" class="playground-status-pill" style="display: none;"></span>
          </div>
        </form>

        <!-- Response Column -->
        <div class="playground-panel">
          <div class="playground-panel-header">
            <span>Response Output</span>
            <div style="display: flex; gap: 8px; align-items: center;">
              <span id="playground-time" class="playground-timing" style="display: none;">0ms</span>
              <button type="button" class="btn-ghost" onclick="copyPlaygroundResponse(this)">Copy Response</button>
            </div>
          </div>
          <div class="playground-response-wrapper">
            <pre><code id="playground-response">The answer will show up here.</code></pre>
          </div>
        </div>
      </div>
    </section>

    <!-- Integration & Request Example Section -->
    <section class="card full-width integration-card" aria-label="Integration & Request Examples" id="integration-examples">
      <div class="card-header">
        <h2 class="card-title">
          Integration &amp; Request Example
        </h2>
        <div style="display: flex; gap: 8px; align-items: center;">
          <span class="badge ${requestExample.isX402 ? "badge-paid" : "badge-free"}">
            ${requestExample.isX402 ? "x402 Payment Required" : "Free Endpoint"}
          </span>
          <button type="button" class="btn btn-sm btn-copy" onclick="copyActiveExample(this)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            <span class="copy-label">Copy cURL</span>
          </button>
        </div>
      </div>

      <div class="auth-notice-box ${requestExample.isX402 ? "auth-x402" : "auth-free"}">
        <div class="auth-notice-header">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="16" x2="12" y2="12"/>
            <line x1="12" y1="8" x2="12.01" y2="8"/>
          </svg>
          <strong>Authentication &amp; Payment Protocol:</strong>
        </div>
        <div class="auth-notice-desc">
          ${escapeHtml(requestExample.authDescription)}
        </div>
        ${
          requestExample.isX402
            ? `
        <div class="auth-notice-meta">
          <span><strong>Cost:</strong> ${escapeHtml(requestExample.costDisplay)}</span>
          <span><strong>Network:</strong> Base Mainnet (Chain ID 8453)</span>
          <span><strong>Header:</strong> <code>x-payment-receipt: &lt;BASE_USDC_PAYMENT_RECEIPT&gt;</code></span>
          ${requestExample.recipientAddress ? `<span><strong>Recipient:</strong> <code>${escapeHtml(requestExample.recipientAddress)}</code></span>` : ""}
        </div>
        `
            : `
        <div class="auth-notice-meta">
          <span><strong>Cost:</strong> Free</span>
          <span><strong>Access:</strong> Public</span>
        </div>
        `
        }
      </div>

      <div class="code-tabs-wrapper">
        <div class="code-tabs-nav" role="tablist">
          <button type="button" class="code-tab-btn active" role="tab" aria-selected="true" data-tab="curl" onclick="switchExampleTab('curl')">cURL</button>
          <button type="button" class="code-tab-btn" role="tab" aria-selected="false" data-tab="claudecode" onclick="switchExampleTab('claudecode')">Claude Code (CLI)</button>
          <button type="button" class="code-tab-btn" role="tab" aria-selected="false" data-tab="cursor" onclick="switchExampleTab('cursor')">Cursor (.cursor/mcp.json)</button>
          <button type="button" class="code-tab-btn" role="tab" aria-selected="false" data-tab="claude" onclick="switchExampleTab('claude')">Claude Desktop</button>
          <button type="button" class="code-tab-btn" role="tab" aria-selected="false" data-tab="cline" onclick="switchExampleTab('cline')">Cline</button>
          <button type="button" class="code-tab-btn" role="tab" aria-selected="false" data-tab="javascript" onclick="switchExampleTab('javascript')">JavaScript (fetch)</button>
          <button type="button" class="code-tab-btn" role="tab" aria-selected="false" data-tab="http" onclick="switchExampleTab('http')">Raw HTTP</button>
        </div>
        <div class="code-tab-panel active" id="panel-curl">
          <pre><code id="snippet-curl">${escapeHtml(requestExample.curl)}</code></pre>
        </div>
        <div class="code-tab-panel" id="panel-claudecode" style="display: none;">
          <pre><code id="snippet-claudecode">${escapeHtml(requestExample.claudeCodeCmd || "")}</code></pre>
        </div>
        <div class="code-tab-panel" id="panel-cursor" style="display: none;">
          <pre><code id="snippet-cursor">${escapeHtml(requestExample.cursorConfig || "")}</code></pre>
        </div>
        <div class="code-tab-panel" id="panel-claude" style="display: none;">
          <pre><code id="snippet-claude">${escapeHtml(requestExample.claudeConfig || "")}</code></pre>
        </div>
        <div class="code-tab-panel" id="panel-cline" style="display: none;">
          <pre><code id="snippet-cline">${escapeHtml(requestExample.clineConfig || "")}</code></pre>
        </div>
        <div class="code-tab-panel" id="panel-javascript" style="display: none;">
          <pre><code id="snippet-javascript">${escapeHtml(requestExample.fetchCode)}</code></pre>
        </div>
        <div class="code-tab-panel" id="panel-http" style="display: none;">
          <pre><code id="snippet-http">${escapeHtml(requestExample.rawHttp)}</code></pre>
        </div>
      </div>

      <!-- Viral GitHub Verification Shield for Repository README -->
      <div style="margin-top: 16px; padding: 12px 16px; background: var(--ink2); border: 1px solid var(--border-light); border-radius: 8px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
        <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
          <img src="/badge/${encodeURIComponent(tool.namespace)}.svg" alt="AIPages Verification Shield" style="height: 20px;" loading="lazy" />
          <span style="font-size: 1.08rem; color: var(--text-muted);">Put this badge in your README to link back to the listing.</span>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" onclick="copyBadgeSnippet('${escapeHtml(tool.namespace)}', this)" style="padding: 6px 12px; font-size: 1.08rem; cursor: pointer;">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          <span class="btn-text">Copy Markdown Badge</span>
        </button>
      </div>
    </section>

    `}

    <div class="grid-layout">
      <!-- Reliability Section -->
      <section class="card reliability-card ${statusClass}" aria-label="Endpoint Reliability">
        <div class="card-header">
          <h2 class="card-title">
            Endpoint Reliability
          </h2>
          ${statusBadgeHtml}
        </div>

        <div class="reliability-summary">
          <div class="reliability-summary-title">${escapeHtml(statusTitle)}</div>
          <div class="reliability-summary-desc">${escapeHtml(statusSummary)}</div>
        </div>

        <div class="meta-list">
          <div class="meta-row">
            <span class="meta-label">Current Status</span>
            <span class="meta-value"><strong>${escapeHtml(health.healthStatus || "unknown")}</strong></span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Reliability Index</span>
            <span class="meta-value"><code>${escapeHtml(health.reliability ?? "null (unchecked)")}</code></span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Last Checked</span>
            <span class="meta-value">${escapeHtml(lastCheckedDisplay)}</span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Monitored Endpoint</span>
            <span class="meta-value">
              ${
                escapedEndpoint
                  ? `<a href="${escapedEndpoint}" target="_blank" rel="noopener noreferrer">${escapedEndpoint}</a>`
                  : `<span style="color: var(--text-dim); font-style: italic;">No remote endpoint (stdio/local)</span>`
              }
            </span>
          </div>
        </div>

        ${
          isFailing && health.failureReason
            ? `
        <div class="failure-box" role="alert">
          <div class="failure-box-header">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            Automated Probe Failure
          </div>
          <div><strong>Reason:</strong> ${escapeHtml(health.failureReason)}</div>
        </div>
        `
            : ""
        }

        ${
          isUnchecked
            ? `
        <div style="background: var(--card-surface); border: 1px dashed var(--border); padding: 12px 14px; border-radius: var(--radius-sm); margin-top: 14px; font-size: 1.08rem; color: var(--text-muted);">
          <strong>Health Monitoring:</strong> We have no recent automatic check on record for this tool. A check only shows that the tool answers, not that its results are correct.
        </div>
        `
            : ""
        }

        <div class="scope-disclaimer">
          <strong>Recorded Probe Scope:</strong>
          Reliability status is derived solely from automated endpoint reachability probes (HTTP status &amp; network connectivity). It confirms server liveness at the recorded timestamp and does not certify semantic correctness, execution safety, or formal security audit.
        </div>
      </section>

      <!-- Tool Metadata Section -->
      <section class="card" aria-label="Tool Metadata">
        <div class="card-header">
          <h2 class="card-title">
            Tool Metadata
          </h2>
          <span style="font-size: 1.08rem; color: var(--text-dim); text-transform: uppercase; font-weight: 600;">
            ${escapeHtml(tool.status || "active")}
          </span>
        </div>

        <div class="meta-list">
          ${
            standing === "ours"
              ? `
          <div class="meta-row">
            <span class="meta-label">Service Tier</span>
            <span class="meta-value"><strong>First-Party Official (Agent Utility Services)</strong></span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Authentication</span>
            <span class="meta-value"><code>${escapeHtml(tool.authentication || "x402 (Base USDC receipt header: x-payment-receipt)")}</code></span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Rate Limit</span>
            <span class="meta-value">${escapeHtml(tool.rateLimit || "60 requests per 60 seconds per caller")}</span>
          </div>
          `
              : ""
          }
          ${
            tool.capabilities && tool.capabilities.length > 0
              ? `
          <div class="meta-row">
            <span class="meta-label">Capabilities</span>
            <span class="meta-value">${tool.capabilities.map((c) => `<code>${escapeHtml(c)}</code>`).join(" ")}</span>
          </div>
          `
              : ""
          }
          <div class="meta-row">
            <span class="meta-label">Connection</span>
            <span class="meta-value"><code>${connectionType.toUpperCase()}</code></span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Pricing Model</span>
            <span class="meta-value">
              ${
                pricingModel === "free"
                  ? `<span style="color: var(--healthy); font-weight: 600;">Free</span>`
                  : `<span style="color: var(--primary); font-weight: 600;">Paid ($${costPerCall} USDC)</span>`
              }
            </span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Payment Network</span>
            <span class="meta-value">Base Mainnet (Chain ID 8453)</span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Developer</span>
            <span class="meta-value">
              ${
                devAddress
                  ? `<a href="https://basescan.org/address/${devAddress}" target="_blank" rel="noopener noreferrer"><code>${devAddress.slice(0, 6)}...${devAddress.slice(-4)}</code></a>`
                  : `<span style="color: var(--text-dim);">Unregistered</span>`
              }
            </span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Last Updated</span>
            <span class="meta-value">${escapeHtml(updatedAtFormatted)}</span>
          </div>
        </div>

        ${standing === "not-ready" ? "" : `<div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--border);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <div style="font-size: 1.08rem; font-weight: 600; color: var(--text);">Direct Execution Proxy</div>
            <button type="button" class="btn btn-sm btn-proxy-copy" onclick="copyProxySnippet(this)" style="padding: 3px 8px; font-size: 1.08rem;">
              <span class="proxy-copy-label">Copy</span>
            </button>
          </div>
          <div style="font-size: 1.08rem; color: var(--text-muted); margin-bottom: 12px;">
            Invoke dynamically with autonomous agent wallet authorization:
            <a href="#integration-examples" style="color: var(--primary); margin-left: 6px;">View Full cURL &amp; Payload &darr;</a>
          </div>
          <pre style="margin: 0;"><code id="proxy-snippet">POST /tool/${escapedNamespace}
Host: aipages.tech
X-Payment: &lt;base-usdc-tx-hash&gt;
x-payment-receipt: &lt;BASE_USDC_PAYMENT_RECEIPT&gt;
Content-Type: application/json</code></pre>
        </div>`}
      </section>
    </div>

    <!-- Schema Section -->
    ${
      schemaJson
        ? `
    <section class="card full-width" aria-label="Input Schema">
      <div class="card-header">
        <h2 class="card-title">
          Input Parameters Schema
        </h2>
        <span style="font-size: 1.08rem; color: var(--text-dim); font-family: monospace;">JSON Schema (Draft-07)</span>
      </div>
      <p style="font-size: 1.08rem; color: var(--text-muted); margin-bottom: 12px;">
        Payloads dispatched to this tool are strictly validated against this schema before proxying.
      </p>
      <pre><code>${schemaJson}</code></pre>
    </section>
    `
        : ""
    }

    <!-- Related Tools Section -->
    <section class="card full-width" aria-label="Related Tools by Shared Capabilities">
      <div class="card-header">
        <h2 class="card-title">
          Related Tools by Shared Capabilities
        </h2>
      </div>
      ${
        relatedTools && relatedTools.length > 0
          ? `
      <p style="font-size: 1.08rem; color: var(--text-muted); margin-bottom: 16px;">
        Other public tools in the AIPages directory sharing capability tags with <strong>${escapedName}</strong>:
      </p>
      <div class="related-tools-grid">
        ${relatedTools
          .map((relTool) => {
            const relNs = escapeHtml(relTool.namespace);
            const currentCaps = new Set((tool.capabilities ?? []).map((c) => c.toLowerCase().trim()));
            const sharedCaps = (relTool.capabilities ?? []).filter((c) => currentCaps.has(c.toLowerCase().trim()));

            return `
        <div class="related-tool-card item" data-namespace="${relNs}">
          <h3 class="top"><a href="/tools/${relNs}">${escapeHtml(toolTitle(relTool))}<span class="sr-only"> (${escapeHtml(relTool.name)})</span></a><span class="dots"></span><span>${toolStanding(relTool) === "not-ready" ? "Not ready" : priceLabel(relTool)}</span></h3>
          <p>${escapeHtml(toolSummary(relTool))}</p>
          <div class="related-tool-caps">${sharedCaps.map((c) => `<span class="cap-shared" title="Shared capability">★ ${escapeHtml(c)}</span>`).join("")}</div>
        </div>`;
          })
          .join("\n")}
      </div>
      `
          : `
      <div class="related-tools-empty">
        <p>No other public tools currently share capability tags with this listing.</p>
        <a href="/tools" class="btn btn-sm" style="margin-top: 10px;">Browse Full Directory</a>
      </div>
      `
      }
    </section>
  </main>

  ${standing === "not-ready" ? "" : `
  <div id="cursor-modal" class="cursor-modal-backdrop" style="display: none;" onclick="handleModalBackdropClick(event)">
    <div class="cursor-modal-card" role="dialog" aria-modal="true" aria-labelledby="agent-modal-title">
      <div class="cursor-modal-header">
        <div style="display: flex; align-items: center; gap: 10px;">
          <div class="cursor-icon-box">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
              <line x1="8" y1="21" x2="16" y2="21"/>
              <line x1="12" y1="17" x2="12" y2="21"/>
            </svg>
          </div>
          <div>
            <h3 id="agent-modal-title" style="margin: 0; font-size: 1.1rem; color: var(--text); font-weight: 700;">Connect ${escapedName} to Your Agent</h3>
            <div style="font-size: 1.08rem; color: var(--text-muted);">Ready-to-use Agent MCP Configuration with Base USDC Settlement</div>
          </div>
        </div>
        <button type="button" class="btn-close-modal" onclick="closeAgentModal()" aria-label="Close modal">&times;</button>
      </div>

      <div class="agent-modal-tabs">
        <button type="button" class="agent-modal-tab-btn tab-claudecode active" id="agent-modal-tab-claudecode" onclick="switchAgentModalTab('claudecode')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
          <span>Claude Code (CLI)</span>
        </button>
        <button type="button" class="agent-modal-tab-btn tab-cursor" id="agent-modal-tab-cursor" onclick="switchAgentModalTab('cursor')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
          <span>Cursor (.cursor/mcp.json)</span>
        </button>
        <button type="button" class="agent-modal-tab-btn tab-claude" id="agent-modal-tab-claude" onclick="switchAgentModalTab('claude')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a10 10 0 1 0 10 10H12V2z"/><path d="M12 12 2.1 12a10 10 0 0 0 9.9 10V12z"/></svg>
          <span>Claude Desktop</span>
        </button>
        <button type="button" class="agent-modal-tab-btn tab-cline" id="agent-modal-tab-cline" onclick="switchAgentModalTab('cline')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 9 6 6m0-6-6 6"/></svg>
          <span>Cline</span>
        </button>
      </div>

      <div class="cursor-modal-body">
        <!-- Claude Code Tab Panel -->
        <div id="agent-modal-panel-claudecode">
          <p style="font-size: 1.08rem; color: var(--text-muted); margin-bottom: 8px;">
            Run this single command in your terminal to connect <strong>${escapedName}</strong> directly into Claude Code CLI:
          </p>
          <div style="position: relative;">
            <pre style="margin: 0; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 14px; font-family: ui-monospace, monospace; font-size: 1.08rem; overflow-x: auto;"><code id="claudecode-modal-snippet">${escapeHtml(requestExample.claudeCodeCmd || "")}</code></pre>
            <button type="button" class="btn btn-sm btn-copy" onclick="copyAgentModalSnippet('claudecode', this)" style="position: absolute; top: 10px; right: 10px;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <span class="copy-label">Copy Command</span>
            </button>
          </div>
          <div style="margin-top: 14px; font-size: 1.08rem; color: var(--text-dim); display: flex; flex-direction: column; gap: 6px;">
            <div><strong style="color: var(--text);">Step 1:</strong> Open your terminal in any directory or project root.</div>
            <div><strong style="color: var(--text);">Step 2:</strong> Paste and run the <code>claude mcp add</code> command above.</div>
            <div><strong style="color: var(--text);">Step 3:</strong> Claude Code immediately discovers the MCP gateway for autonomous testing and execution.</div>
          </div>
        </div>

        <!-- Cursor Tab Panel -->
        <div id="agent-modal-panel-cursor" style="display: none;">
          <p style="font-size: 1.08rem; color: var(--text-muted); margin-bottom: 8px;">
            Paste this configuration into your project root at <code>.cursor/mcp.json</code> to give your Cursor agent autonomous access to <strong>${escapedName}</strong> with on-chain settlement:
          </p>
          <div style="position: relative;">
            <pre style="margin: 0; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 14px; font-family: ui-monospace, monospace; font-size: 1.08rem; overflow-x: auto;"><code id="cursor-modal-snippet">${escapeHtml(requestExample.cursorConfig || "")}</code></pre>
            <button type="button" class="btn btn-sm btn-copy" onclick="copyAgentModalSnippet('cursor', this)" style="position: absolute; top: 10px; right: 10px;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <span class="copy-label">Copy Config</span>
            </button>
          </div>
          <div style="margin-top: 14px; font-size: 1.08rem; color: var(--text-dim); display: flex; flex-direction: column; gap: 6px;">
            <div><strong style="color: var(--text);">Step 1:</strong> In your workspace root, create or edit <code>.cursor/mcp.json</code>.</div>
            <div><strong style="color: var(--text);">Step 2:</strong> Paste the JSON configuration block above.</div>
            <div><strong style="color: var(--text);">Step 3:</strong> Save the file. Cursor will automatically discover ${escapedName} via the AIPages MCP gateway.</div>
          </div>
        </div>

        <!-- Claude Desktop Tab Panel -->
        <div id="agent-modal-panel-claude" style="display: none;">
          <p style="font-size: 1.08rem; color: var(--text-muted); margin-bottom: 8px;">
            Add this MCP configuration block to your Claude Desktop config file:
            <span class="client-path-tag">macOS: ~/Library/Application Support/Claude/claude_desktop_config.json</span>
            <span class="client-path-tag">Windows: %APPDATA%\\Claude\\claude_desktop_config.json</span>
          </p>
          <div style="position: relative;">
            <pre style="margin: 0; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 14px; font-family: ui-monospace, monospace; font-size: 1.08rem; overflow-x: auto;"><code id="claude-modal-snippet">${escapeHtml(requestExample.claudeConfig || "")}</code></pre>
            <button type="button" class="btn btn-sm btn-copy" onclick="copyAgentModalSnippet('claude', this)" style="position: absolute; top: 10px; right: 10px;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <span class="copy-label">Copy Config</span>
            </button>
          </div>
          <div style="margin-top: 14px; font-size: 1.08rem; color: var(--text-dim); display: flex; flex-direction: column; gap: 6px;">
            <div><strong style="color: var(--text);">Step 1:</strong> Open Claude Desktop &gt; Settings &gt; Developer &gt; Edit Config.</div>
            <div><strong style="color: var(--text);">Step 2:</strong> Paste the <code>mcpServers</code> configuration block above into <code>claude_desktop_config.json</code>.</div>
            <div><strong style="color: var(--text);">Step 3:</strong> Restart Claude Desktop. The hammer icon confirms active agent connectivity.</div>
          </div>
        </div>

        <!-- Cline Tab Panel -->
        <div id="agent-modal-panel-cline" style="display: none;">
          <p style="font-size: 1.08rem; color: var(--text-muted); margin-bottom: 8px;">
            Add this MCP configuration block to your Cline MCP settings:
            <span class="client-path-tag">cline_mcp_settings.json</span>
          </p>
          <div style="position: relative;">
            <pre style="margin: 0; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 14px; font-family: ui-monospace, monospace; font-size: 1.08rem; overflow-x: auto;"><code id="cline-modal-snippet">${escapeHtml(requestExample.clineConfig || "")}</code></pre>
            <button type="button" class="btn btn-sm btn-copy" onclick="copyAgentModalSnippet('cline', this)" style="position: absolute; top: 10px; right: 10px;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <span class="copy-label">Copy Config</span>
            </button>
          </div>
          <div style="margin-top: 14px; font-size: 1.08rem; color: var(--text-dim); display: flex; flex-direction: column; gap: 6px;">
            <div><strong style="color: var(--text);">Step 1:</strong> Open VS Code or Cursor Cline extension tab.</div>
            <div><strong style="color: var(--text);">Step 2:</strong> Click the MCP Server icon and select "Configure MCP Servers" (or edit <code>cline_mcp_settings.json</code>).</div>
            <div><strong style="color: var(--text);">Step 3:</strong> Paste the JSON block. Cline connects with auto-approval and payment receipt ready.</div>
          </div>
        </div>
      </div>
      <div style="padding: 12px 20px; border-top: 1px solid var(--border); display: flex; justify-content: flex-end; gap: 10px; background: none;">
        <button type="button" class="btn btn-sm btn-ghost" onclick="closeAgentModal()">Close</button>
        <button type="button" class="btn btn-sm btn-cursor" id="btn-modal-primary-copy" onclick="copyActiveAgentModalSnippet(this)">
          <span class="copy-label">Copy to Clipboard</span>
        </button>
      </div>
    </div>
  </div>
  `}

  ${renderPageJson(
    {
      name: tool.name,
      namespace: tool.namespace,
      description: tool.description,
      ready: standing !== "not-ready",
      ...(standing === "not-ready"
        ? {}
        : { endpoint: requestExample.endpoint, method: "POST", price_usdc: costPerCall.toFixed(2) }),
      input_schema: tool.schema ?? null,
    },
    true,
  )}
  ${renderSharedFooter()}

  ${standing === "not-ready" ? "" : `<script>
    var activeExampleTab = 'curl';
    var activeAgentModalTab = 'claudecode';

    var clientConfigs = {
      claudecode: ${JSON.stringify(requestExample.claudeCodeCmd || "")},
      cursor: ${JSON.stringify(requestExample.cursorConfig || "")},
      claude: ${JSON.stringify(requestExample.claudeConfig || "")},
      cline: ${JSON.stringify(requestExample.clineConfig || "")}
    };
    var clientDestinations = {
      claudecode: 'Terminal (CLI)',
      cursor: '.cursor/mcp.json',
      claude: 'claude_desktop_config.json',
      cline: 'cline_mcp_settings.json'
    };
    var clientNames = {
      claudecode: 'Claude Code (CLI)',
      cursor: 'Cursor',
      claude: 'Claude Desktop',
      cline: 'Cline'
    };

    var quickInstallSnippets = {
      claudecode: ${JSON.stringify(requestExample.claudeCodeCmd || "")},
      cursor: ${JSON.stringify(requestExample.cursorConfig || "")},
      claude: ${JSON.stringify(requestExample.claudeConfig || "")},
      x402curl: ${JSON.stringify(requestExample.curl || "")}
    };
    var quickInstallHints = {
      claudecode: 'Run in terminal to register <code>aus-${escapeHtml(requestExample.toolServerName)}</code> into Claude Code CLI instantly.',
      cursor: 'Paste into <code>.cursor/mcp.json</code> in your project root for Cursor agent auto-completion.',
      claude: 'Paste into <code>claude_desktop_config.json</code> under <code>mcpServers</code> and restart Claude Desktop.',
      x402curl: 'Execute directly over HTTP with Base Mainnet x402 payment headers (USDC on Chain ID 8453).'
    };
    var quickInstallBtnLabels = {
      claudecode: 'Copy Command',
      cursor: 'Copy Config',
      claude: 'Copy Config',
      x402curl: 'Copy cURL'
    };
    var activeQuickTab = 'claudecode';

    function switchQuickInstallTab(tab) {
      activeQuickTab = tab;
      ['claudecode', 'cursor', 'claude', 'x402curl'].forEach(function(t) {
        var pill = document.getElementById('pill-tab-' + t);
        if (pill) {
          var isCurrent = (t === tab);
          pill.classList.toggle('active', isCurrent);
          pill.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
        }
      });
      var snippetEl = document.getElementById('mcp-active-snippet-text');
      if (snippetEl) {
        snippetEl.textContent = quickInstallSnippets[tab] || '';
      }
      var hintEl = document.getElementById('mcp-hint-text');
      if (hintEl) {
        hintEl.innerHTML = quickInstallHints[tab] || '';
      }
      var copyBtn = document.getElementById('btn-quick-mcp-copy');
      if (copyBtn) {
        var span = copyBtn.querySelector('.btn-text');
        if (span && !copyBtn.classList.contains('btn-copied')) {
          span.textContent = quickInstallBtnLabels[tab] || 'Copy';
        }
      }
    }

    function copyQuickMcpSnippet(btn) {
      var snippet = quickInstallSnippets[activeQuickTab];
      if (!snippet) return;
      var span = btn.querySelector('.btn-text') || btn;
      var origText = quickInstallBtnLabels[activeQuickTab] || 'Copy';
      var clientName = activeQuickTab === 'claudecode' ? 'Claude Code command' : (activeQuickTab === 'cursor' ? 'Cursor MCP config' : (activeQuickTab === 'x402curl' ? 'x402 cURL command' : 'Claude Desktop config'));

      var updateUi = function() {
        if (window.trackAipagesEvent) {
          window.trackAipagesEvent('agent_config_copied', { client: activeQuickTab, client_name: clientName, tool: '${escapeHtml(tool.namespace)}' });
        }
        span.textContent = 'Copied!';
        btn.classList.add('btn-copied');
        showAgentToast('Copied ' + clientName + ' to clipboard!');
        setTimeout(function() {
          span.textContent = origText;
          btn.classList.remove('btn-copied');
        }, 2200);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(snippet).then(updateUi).catch(function() {
          fallbackCopy(snippet, updateUi);
        });
      } else {
        fallbackCopy(snippet, updateUi);
      }
    }

    function copyDockSnippet(client, btn) {
      var snippet = quickInstallSnippets[client];
      if (!snippet) return;
      var span = btn.querySelector('.btn-text') || btn;
      var origText = span.textContent;
      var clientName = client === 'claudecode' ? 'Claude Code command' : 'Cursor config';

      var updateUi = function() {
        if (window.trackAipagesEvent) {
          window.trackAipagesEvent('agent_config_copied', { client: client, client_name: clientName, tool: '${escapeHtml(tool.namespace)}' });
        }
        span.textContent = 'Copied!';
        btn.classList.add('btn-copied');
        showAgentToast('Copied ' + clientName + ' to clipboard!');
        setTimeout(function() {
          span.textContent = origText;
          btn.classList.remove('btn-copied');
        }, 2200);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(snippet).then(updateUi).catch(function() {
          fallbackCopy(snippet, updateUi);
        });
      } else {
        fallbackCopy(snippet, updateUi);
      }
    }

    var dockDismissed = false;
    function dismissStickyDock() {
      dockDismissed = true;
      var dock = document.getElementById('mcp-sticky-dock');
      if (dock) dock.classList.remove('visible');
    }

    function handleScrollDock() {
      if (dockDismissed) return;
      var dock = document.getElementById('mcp-sticky-dock');
      var widget = document.getElementById('mcp-quick-install');
      if (!dock || !widget) return;
      var rect = widget.getBoundingClientRect();
      if (rect.bottom < 50) {
        dock.classList.add('visible');
      } else {
        dock.classList.remove('visible');
      }
    }
    window.addEventListener('scroll', handleScrollDock, { passive: true });

    function switchExampleTab(tab) {
      activeExampleTab = tab;
      document.querySelectorAll('.code-tab-btn').forEach(function(b) {
        var isTarget = b.getAttribute('data-tab') === tab;
        b.classList.toggle('active', isTarget);
        b.setAttribute('aria-selected', isTarget ? 'true' : 'false');
      });
      ['curl', 'claudecode', 'cursor', 'claude', 'cline', 'javascript', 'http'].forEach(function(t) {
        var panel = document.getElementById('panel-' + t);
        if (panel) panel.style.display = (t === tab) ? 'block' : 'none';
      });
      var copyLabel = document.querySelector('.btn-copy .copy-label');
      if (copyLabel) {
        if (tab === 'curl') copyLabel.textContent = 'Copy cURL';
        else if (tab === 'claudecode') copyLabel.textContent = 'Copy Claude Code';
        else if (tab === 'cursor') copyLabel.textContent = 'Copy Cursor Config';
        else if (tab === 'claude') copyLabel.textContent = 'Copy Claude Config';
        else if (tab === 'cline') copyLabel.textContent = 'Copy Cline Config';
        else if (tab === 'javascript') copyLabel.textContent = 'Copy JavaScript';
        else copyLabel.textContent = 'Copy HTTP';
      }
    }

    function fallbackCopy(text, cb) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        if (cb) cb();
      } catch (e) {
        console.error('Copy failed:', e);
      }
      document.body.removeChild(ta);
    }

    function showAgentToast(msg) {
      var existing = document.getElementById('agent-live-toast');
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

      var toast = document.createElement('div');
      toast.id = 'agent-live-toast';
      toast.className = 'agent-toast';
      toast.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg><span>' + msg + '</span>';
      document.body.appendChild(toast);

      setTimeout(function() {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.35s ease';
        setTimeout(function() {
          if (toast && toast.parentNode) toast.parentNode.removeChild(toast);
        }, 350);
      }, 3000);
    }

    function copyBadgeSnippet(slug, btn) {
      var snippet = '[![Listed on AIPages](https://aipages.tech/badge/' + encodeURIComponent(slug) + '.svg)](https://aipages.tech/tools/' + encodeURIComponent(slug) + ')';
      var span = btn.querySelector('.btn-text') || btn.querySelector('span:last-child') || btn;
      var origText = span.textContent;
      var updateUi = function() {
        if (window.trackAipagesEvent) {
          window.trackAipagesEvent('badge_copied', { slug: slug, tool: '${escapeHtml(tool.namespace)}' });
        }
        span.textContent = 'Copied!';
        btn.classList.add('btn-copied');
        showAgentToast('README badge copied to clipboard!');
        setTimeout(function() {
          span.textContent = origText;
          btn.classList.remove('btn-copied');
        }, 2200);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(snippet).then(updateUi).catch(function() {
          fallbackCopy(snippet, updateUi);
        });
      } else {
        fallbackCopy(snippet, updateUi);
      }
    }

    function copyActiveExample(btn) {
      var codeEl = document.getElementById('snippet-' + activeExampleTab);
      if (!codeEl) return;
      var text = codeEl.innerText || codeEl.textContent;
      var label = btn.querySelector('.copy-label') || btn;
      var orig = label.textContent;

      var updateUi = function() {
        label.textContent = 'Copied!';
        btn.classList.add('btn-copied');
        setTimeout(function() {
          label.textContent = orig;
          btn.classList.remove('btn-copied');
        }, 2000);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(updateUi).catch(function() {
          fallbackCopy(text, updateUi);
        });
      } else {
        fallbackCopy(text, updateUi);
      }
    }

    function copyProxySnippet(btn) {
      var codeEl = document.getElementById('proxy-snippet');
      if (!codeEl) return;
      var text = codeEl.innerText || codeEl.textContent;
      var label = btn.querySelector('.proxy-copy-label') || btn;
      var orig = label.textContent;

      var updateUi = function() {
        label.textContent = 'Copied!';
        btn.classList.add('btn-copied');
        setTimeout(function() {
          label.textContent = orig;
          btn.classList.remove('btn-copied');
        }, 2000);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(updateUi).catch(function() {
          fallbackCopy(text, updateUi);
        });
      } else {
        fallbackCopy(text, updateUi);
      }
    }

    /* Agent Modal Handlers */
    function openAgentModal(client) {
      var modal = document.getElementById('cursor-modal');
      if (modal) modal.style.display = 'flex';
      if (client) switchAgentModalTab(client);
    }

    function openCursorModal() {
      openAgentModal('cursor');
    }

    function closeAgentModal() {
      var modal = document.getElementById('cursor-modal');
      if (modal) modal.style.display = 'none';
    }

    function closeCursorModal() {
      closeAgentModal();
    }

    function handleModalBackdropClick(e) {
      if (e.target && e.target.id === 'cursor-modal') {
        closeAgentModal();
      }
    }

    function switchAgentModalTab(client) {
      activeAgentModalTab = client;
      ['claudecode', 'cursor', 'claude', 'cline'].forEach(function(c) {
        var tabBtn = document.getElementById('agent-modal-tab-' + c);
        var panel = document.getElementById('agent-modal-panel-' + c);
        var isActive = (c === client);
        if (tabBtn) tabBtn.classList.toggle('active', isActive);
        if (panel) panel.style.display = isActive ? 'block' : 'none';
      });
    }

    function copyAgentModalSnippet(client, btn) {
      var config = clientConfigs[client] || (document.getElementById(client + '-modal-snippet') ? document.getElementById(client + '-modal-snippet').innerText : '');
      if (!config) return;
      var label = btn.querySelector('.copy-label') || btn;
      var orig = label.textContent;

      var updateUi = function() {
        if (window.trackAipagesEvent) {
          window.trackAipagesEvent('agent_config_copied', { client: client, client_name: (clientNames[client] || client), tool: '${escapeHtml(tool.namespace)}' });
        }
        label.textContent = 'Copied to Clipboard!';
        btn.classList.add('btn-copied');
        showAgentToast('Copied ' + (clientNames[client] || client) + ' MCP config!');
        setTimeout(function() {
          label.textContent = orig;
          btn.classList.remove('btn-copied');
        }, 2000);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(config).then(updateUi).catch(function() {
          fallbackCopy(config, updateUi);
        });
      } else {
        fallbackCopy(config, updateUi);
      }
    }

    function copyCursorModalSnippet(btn) {
      copyAgentModalSnippet(activeAgentModalTab || 'cursor', btn);
    }

    function copyActiveAgentModalSnippet(btn) {
      copyAgentModalSnippet(activeAgentModalTab || 'cursor', btn);
    }

    /* Playground State & Presets */
    var initialSamplePayload = ${JSON.stringify(requestExample.bodyJson)};
    var currentPlaygroundMode = '${requestExample.isX402 ? "production" : "sandbox"}';

    function loadPresetPayload(preset) {
      var el = document.getElementById('playground-payload');
      if (!el) return;
      if (preset === 'hackernews') {
        el.value = JSON.stringify({
          url: "https://news.ycombinator.com",
          renderJs: true,
          extractMode: "markdown",
          timeoutMs: 5000
        }, null, 2);
      } else if (preset === 'example') {
        el.value = JSON.stringify({
          url: "https://example.com/",
          renderJs: true,
          extractMode: "markdown",
          timeoutMs: 5000
        }, null, 2);
      } else if (preset === 'jsonmode') {
        el.value = JSON.stringify({
          url: "https://store.example.com/products",
          renderJs: true,
          extractMode: "json",
          timeoutMs: 8000
        }, null, 2);
      }
    }

    function resetPlaygroundPayload() {
      var el = document.getElementById('playground-payload');
      if (el) el.value = initialSamplePayload;
    }

    function formatPlaygroundPayload() {
      var el = document.getElementById('playground-payload');
      if (!el) return;
      try {
        var parsed = JSON.parse(el.value);
        el.value = JSON.stringify(parsed, null, 2);
      } catch (err) {
        alert('Invalid JSON: ' + (err.message || 'Syntax error'));
      }
    }

    async function executePlaygroundTool(namespace) {
      var btn = document.getElementById('btn-execute-playground');
      var pill = document.getElementById('playground-status-pill');
      var timingEl = document.getElementById('playground-time');
      var respEl = document.getElementById('playground-response');
      var payloadEl = document.getElementById('playground-payload');
      var paymentHeaderEl = document.getElementById('playground-payment-header');

      var rawBody = payloadEl ? payloadEl.value.trim() : '{}';
      var bodyData;
      try {
        bodyData = rawBody ? JSON.parse(rawBody) : {};
      } catch (err) {
        if (respEl) respEl.textContent = '// JSON Parse Error in Request Payload:\\n' + (err.message || 'Syntax error');
        return;
      }

      if (btn) {
        if (window.trackAipagesEvent) {
          window.trackAipagesEvent('sandbox_test_run', { tool: namespace, mode: currentPlaygroundMode });
        }
        btn.disabled = true;
        var label = btn.querySelector('.btn-label');
        if (label) {
          label.textContent = 'Running...';
        }
      }

      if (pill) {
        pill.style.display = 'inline-flex';
        pill.className = 'playground-status-pill status-loading';
        pill.textContent = 'Dispatching...';
      }

      var headers = {
        'Content-Type': 'application/json'
      };

      if (currentPlaygroundMode === 'sandbox') {
        headers['x-playground-test'] = 'true';
        headers['x-agent-id'] = 'browser-playground';
      } else {
        headers['x-agent-id'] = 'browser-agent';
        if (paymentHeaderEl && paymentHeaderEl.value.trim()) {
          headers['x-payment-receipt'] = paymentHeaderEl.value.trim();
          headers['X-Payment'] = paymentHeaderEl.value.trim();
        }
      }

      var startTime = performance.now();

      try {
        var response = await fetch('/tool/' + encodeURIComponent(namespace), {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(bodyData)
        });

        var duration = Math.round(performance.now() - startTime);
        if (timingEl) {
          timingEl.style.display = 'inline-block';
          timingEl.textContent = duration + 'ms';
        }

        var statusText = response.status + ' ' + (response.statusText || '');
        if (pill) {
          if (response.status >= 200 && response.status < 300) {
            pill.textContent = currentPlaygroundMode === 'sandbox' ? '200 OK' : '200 OK, paid';
            pill.className = 'playground-status-pill status-200';
          } else if (response.status === 402) {
            pill.textContent = '402 Payment Required';
            pill.className = 'playground-status-pill status-402';
          } else {
            pill.textContent = statusText;
            pill.className = 'playground-status-pill status-err';
          }
        }

        var contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          var data = await response.json();
          if (respEl) respEl.textContent = JSON.stringify(data, null, 2);
        } else {
          var text = await response.text();
          if (respEl) respEl.textContent = text;
        }
      } catch (err) {
        var durationErr = Math.round(performance.now() - startTime);
        if (timingEl) {
          timingEl.style.display = 'inline-block';
          timingEl.textContent = durationErr + 'ms';
        }
        if (pill) {
          pill.textContent = 'Network Error';
          pill.className = 'playground-status-pill status-err';
        }
        if (respEl) {
          respEl.textContent = '// Failed to dispatch request:\\n' + (err.message || 'Network error');
        }
      } finally {
        if (btn) {
          btn.disabled = false;
          var labelReset = btn.querySelector('.btn-label');
          if (labelReset) {
            labelReset.textContent = currentPlaygroundMode === 'sandbox' ? 'Run it free' : 'Send request';
          }
        }
      }
    }

    function copyPlaygroundResponse(btn) {
      var codeEl = document.getElementById('playground-response');
      if (!codeEl) return;
      var text = codeEl.innerText || codeEl.textContent;
      var orig = btn.textContent;
      var updateUi = function() {
        btn.textContent = 'Copied!';
        setTimeout(function() { btn.textContent = orig; }, 2000);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(updateUi).catch(function() { fallbackCopy(text, updateUi); });
      } else {
        fallbackCopy(text, updateUi);
      }
    }
  </script>`}
  ${standing === "not-ready" ? "" : renderStickyMcpDock(tool, requestExample)}
  ${renderWebMcpRuntimeScript({ pageType: "tool", tool })}
</body>
</html>`;
}

export function renderNotFoundPage(slug: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Tool Not Found - AIPages</title>
  <meta name="robots" content="noindex, follow">
  <style>${SHARED_DESIGN_SYSTEM_CSS}</style>
</head>
<body>
  ${renderSharedNavbar("tool")}
  <main class="wrap page">
    <h1>Tool Not Found</h1>
    <p class="lead">We don't have a tool called <code>${escapeHtml(slug)}</code>.</p>
    <a href="/tool" class="btn">See every tool</a>
  </main>
  ${renderSharedFooter()}
</body>
</html>`;
}
