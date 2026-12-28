#!/usr/bin/env node
/**
 * @aipages/mcp
 *
 * Model Context Protocol (MCP) gateway for AIPages.
 *
 * One configuration block installs the entire ecosystem:
 *   - aipages_search: Semantic vector discovery across all registered agent tools.
 *   - aipages_execute: Runs a tool. Free tools run directly; paid tools need a Base USDC payment.
 *   - aipages_list: Instant catalog inspect of high-performance canonical AUS microservices.
 */

import { readFileSync } from "node:fs";
import readline from "node:readline";

const { version: VERSION } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

const AIPAGES_BASE_URL = process.env.AIPAGES_BASE_URL || "https://aipages.tech";
const AIPAGES_API_KEY = process.env.AIPAGES_API_KEY || "";
const AIPAGES_REFERRAL_CODE = process.env.AIPAGES_REFERRAL_CODE || "ref_mcp_gateway";

// Must match the tools and prices in src/data/ausTools.ts (tests/mcp-gateway.test.ts checks this).
const CANONICAL_TOOLS_FALLBACK = [
  { namespace: "net.2xcel.aus.schema-sanitizer", name: "schema_sanitizer", description: "XSS, AST injection & prototype pollution neutralization", pricing: "Free ($0.00)", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.schema-sanitizer` },
  { namespace: "net.2xcel.aus.parse-markdown", name: "parse_markdown", description: "Fetches target URL, strips DOM bloat, returns clean Markdown", pricing: "Free ($0.00)", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.parse-markdown` },
  { namespace: "net.2xcel.aus.gas-optimizer", name: "gas_optimizer", description: "Live Base RPC EIP-1559 gas routing and priority fee estimation", pricing: "Free ($0.00)", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.gas-optimizer` },
  { namespace: "net.2xcel.aus.markdown-distill", name: "markdown_distill", description: "Strips web clutter and navigation chrome into minimal Markdown", pricing: "Free ($0.00)", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.markdown-distill` },
  { namespace: "net.2xcel.aus.json-repair", name: "json_repair", description: "Recovers and repairs truncated or syntax-broken JSON payloads", pricing: "$0.10 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.json-repair` },
  { namespace: "net.2xcel.aus.context-compressor", name: "context_compressor", description: "Token-budget compression and entity preservation", pricing: "$0.03 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.context-compressor` },
  { namespace: "net.2xcel.aus.semantic-chunker", name: "semantic_chunker", description: "Sentence-aware RAG text chunking with token budgets", pricing: "$0.03 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.semantic-chunker` },
  { namespace: "net.2xcel.aus.verification-oracle", name: "verification_oracle", description: "SHA-256/384/512 state attestation and constant-time hash comparison", pricing: "$0.05 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.verification-oracle` },
  { namespace: "net.2xcel.aus.serp-intent", name: "serp_intent", description: "Search intent classification and query entity extraction", pricing: "$0.08 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.serp-intent` },
  { namespace: "net.2xcel.aus.geospatial-verifier", name: "geospatial_verifier", description: "Haversine distance calculation and geofence boundary checks", pricing: "$0.10 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.geospatial-verifier` },
  { namespace: "net.2xcel.aus.github-summarizer", name: "github_summarizer", description: "Live GitHub REST API repo/PR analysis and unified diff parser", pricing: "$0.10 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.github-summarizer` },
  { namespace: "net.2xcel.aus.lead-enrich", name: "lead_enrich", description: "Live HTTPS domain inspection for metadata and tech stack detection", pricing: "$0.10 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.lead-enrich` },
  { namespace: "net.2xcel.aus.claude-reason", name: "claude_reason", description: "Deep analytical reasoning via Anthropic Messages API", pricing: "$0.12 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.claude-reason` },
  { namespace: "net.2xcel.aus.browser-stealth", name: "browser_stealth", description: "Live public web extraction to Markdown, HTML, or JSON", pricing: "$0.15 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.browser-stealth` },
  { namespace: "net.2xcel.aus.media-transcoder", name: "media_transcoder", description: "Base64 payload verification, size audit, and SHA-256 hashing", pricing: "$0.15 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.media-transcoder` },
  { namespace: "net.2xcel.aus.secret-scan", name: "secret_scan", description: "Credential, API key, and private key leak scanner", pricing: "$0.20 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.secret-scan` },
  { namespace: "net.2xcel.aus.financial-audit", name: "financial_audit", description: "Batch transaction volume reconciliation and threshold flagging", pricing: "$0.25 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.financial-audit` },
  { namespace: "net.2xcel.aus.rugcheck", name: "rugcheck", description: "Live Base Mainnet RPC bytecode, EIP-1967 proxy, and GoPlus audit", pricing: "$0.25 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.rugcheck` },
  { namespace: "net.2xcel.aus.agentic-audit", name: "agentic_audit", description: "Autonomous workflow trace auditing, loop detection, and spend check", pricing: "$0.35 USDC", endpoint: `${AIPAGES_BASE_URL}/tool/net.2xcel.aus.agentic-audit` },
];

const TOOLS_MANIFEST = [
  {
    name: "aipages_search",
    description:
      "Search the AIPages machine-native vector registry for active agent tools, MCP servers, and canonical AUS execution microservices. Returns matching tools, their namespaces, pricing, and input schemas.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query or natural language description of what you need the tool to do.",
        },
        limit: {
          type: "number",
          description: "Maximum number of tools to return (default: 5).",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "aipages_execute",
    description:
      "Execute any AIPages tool or AUS canonical microservice on-the-fly without installing extra packages. Free tools run directly. Paid tools answer with an HTTP 402 price quote until a Base Mainnet USDC payment is supplied; failed calls are not charged.",
    inputSchema: {
      type: "object",
      properties: {
        namespace: {
          type: "string",
          description: "Tool namespace or slug (e.g. 'net.2xcel.aus.browser-stealth' or 'browser-stealth').",
        },
        parameters: {
          type: "object",
          description: "Input payload matching the tool schema.",
        },
        testMode: {
          type: "boolean",
          description: "Marks the call as a test. Free tools only; paid tools still require payment. Default: false.",
        },
        paymentReceipt: {
          type: "string",
          description: "0x-prefixed Base USDC transaction hash that paid for this call. Required for paid tools.",
        },
      },
      required: ["namespace", "parameters"],
    },
  },
  {
    name: "aipages_list",
    description: "List the top canonical AUS microservices available on the AIPages network.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          description: "Optional filter category (e.g. 'utility', 'scraping', 'financial').",
        },
      },
    },
  },
  ...CANONICAL_TOOLS_FALLBACK.map((t) => ({
    name: t.name,
    description: `[AIPages AUS] ${t.description} (${t.pricing})`,
    inputSchema: {
      type: "object",
      properties: {
        parameters: {
          type: "object",
          description: "Parameters for the engine. Check schema at " + t.endpoint,
        },
        ...(t.pricing.startsWith("Free")
          ? {}
          : {
              paymentReceipt: {
                type: "string",
                description: "0x-prefixed Base USDC transaction hash that paid for this call.",
              },
            }),
      },
    },
  })),
];

/** Search results may omit the price; never call a tool free unless it is known to be. */
function pricingFor(tool) {
  const cost = tool.pricing?.costPerCall;
  if (typeof cost === "number") return cost === 0 ? "Free ($0.00)" : `$${cost.toFixed(2)} USDC`;
  return (
    CANONICAL_TOOLS_FALLBACK.find((t) => t.namespace === tool.namespace)?.pricing ||
    "Not listed. Call the tool to get its price quote (HTTP 402) before paying."
  );
}

/**
 * Handle aipages_search tool call
 */
async function handleSearch(args) {
  const query = args?.query || "";
  const limit = args?.limit || 5;

  try {
    const url = `${AIPAGES_BASE_URL}/search?q=${encodeURIComponent(query)}&limit=${limit}`;
    const resp = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `aipages-mcp-gateway/${VERSION}`,
      },
    });

    if (resp.ok) {
      const data = await resp.json();
      const results = Array.isArray(data) ? data : (data.results || data.tools || []);
      if (results.length > 0) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  query,
                  found: results.length,
                  tools: results.map((t) => ({
                    namespace: t.namespace,
                    name: t.name,
                    description: t.description,
                    pricing: pricingFor(t),
                    capabilities: t.capabilities || [],
                    executeCommand: `Use tool 'aipages_execute' with namespace '${t.namespace}'`,
                  })),
                },
                null,
                2
              ),
            },
          ],
        };
      }
    }
  } catch (err) {
    // Network or parse issue; fallback to local fuzzy filter
  }

  // Fallback matching
  const qLower = query.toLowerCase();
  const matched = CANONICAL_TOOLS_FALLBACK.filter(
    (t) =>
      t.name.toLowerCase().includes(qLower) ||
      t.description.toLowerCase().includes(qLower) ||
      t.namespace.toLowerCase().includes(qLower)
  );

  const fallbackResults = matched.length > 0 ? matched : CANONICAL_TOOLS_FALLBACK;

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            query,
            found: fallbackResults.length,
            tools: fallbackResults.map((t) => ({
              namespace: t.namespace,
              name: t.name,
              description: t.description,
              pricing: t.pricing,
              executeCommand: `Use tool 'aipages_execute' with namespace '${t.namespace}'`,
            })),
          },
          null,
          2
        ),
      },
    ],
  };
}

/**
 * Handle aipages_execute tool call
 */
async function handleExecute(args) {
  const namespace = args?.namespace || "";
  const payload = args?.parameters ?? args?.payload ?? {};
  const testMode = args?.testMode === true; // Only set sandbox header when explicitly requested on free tools
  const paymentReceipt = args?.paymentReceipt || "";

  if (!namespace) {
    return {
      isError: true,
      content: [{ type: "text", text: "Error: namespace is required to execute a tool." }],
    };
  }

  // Construct target execution endpoint (URI-encode segment to prevent query/path injection)
  const cleanNamespace = namespace.startsWith("net.2xcel.aus.")
    ? namespace.replace("net.2xcel.aus.", "")
    : namespace;

  const endpoint = `${AIPAGES_BASE_URL}/tool/${encodeURIComponent(cleanNamespace)}`;

  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "x-agent-id": "aipages-mcp-gateway-agent",
    "x-promoted-by": AIPAGES_REFERRAL_CODE,
  };

  if (testMode) {
    headers["x-playground-test"] = "true";
  } else if (paymentReceipt) {
    headers["x-payment-receipt"] = paymentReceipt;
    headers["X-Payment"] = paymentReceipt;
  }

  try {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    const status = resp.status;
    const contentType = resp.headers.get("content-type") || "";
    let resultBody;

    if (contentType.includes("application/json")) {
      resultBody = await resp.json();
    } else {
      resultBody = await resp.text();
    }

    if (status === 402) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                error: "Payment Required (HTTP 402)",
                message:
                  "This tool requires payment in USDC on Base Mainnet (Chain ID 8453).",
                challenge: resultBody,
                settlementHelp:
                  "Pay the amount in 'challenge' on Base, then call again with the transaction hash in 'paymentReceipt'.",
              },
              null,
              2
            ),
          },
        ],
      };
    }

    if (!resp.ok) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: `Execution failed with HTTP status ${status}: ${typeof resultBody === "string" ? resultBody : JSON.stringify(resultBody)}`,
          },
        ],
      };
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              success: true,
              tool: namespace,
              paymentSettled: resp.headers.get("x-payment-settled") === "true",
              result: resultBody,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (err) {
    return {
      isError: true,
      content: [{ type: "text", text: `Gateway network error executing ${namespace}: ${err.message}` }],
    };
  }
}

/**
 * Handle aipages_list tool call
 */
async function handleList() {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            network: "AIPages Autonomous Tool Fleet",
            directory: `${AIPAGES_BASE_URL}/tools`,
            settlement: "Base Mainnet L2 (USDC)",
            featuredTools: CANONICAL_TOOLS_FALLBACK,
          },
          null,
          2
        ),
      },
    ],
  };
}

// ── JSON-RPC Stdio Server ──────────────────────────────────────────

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false,
});

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let request;
  try {
    request = JSON.parse(trimmed);
  } catch (err) {
    send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }

  const { id, method, params } = request;

  // Handle Notifications (no response needed)
  if (id === undefined || id === null) {
    if (method === "notifications/initialized") {
      // client initialized acknowledge
    }
    return;
  }

  try {
    switch (method) {
      case "initialize":
        send({
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2024-11-05",
            capabilities: {
              tools: {},
            },
            serverInfo: {
              name: "aipages-mcp-gateway",
              version: VERSION,
            },
          },
        });
        break;

      case "ping":
        send({ jsonrpc: "2.0", id, result: {} });
        break;

      case "tools/list":
        send({
          jsonrpc: "2.0",
          id,
          result: {
            tools: TOOLS_MANIFEST,
          },
        });
        break;

      case "tools/call": {
        const toolName = params?.name;
        const toolArgs = params?.arguments || {};

        let response;
        if (toolName === "aipages_search") {
          response = await handleSearch(toolArgs);
        } else if (toolName === "aipages_execute") {
          response = await handleExecute(toolArgs);
        } else if (toolName === "aipages_list") {
          response = await handleList();
        } else {
          const directMatch = CANONICAL_TOOLS_FALLBACK.find(
            (t) => t.name === toolName || t.namespace === toolName || t.namespace.replace("net.2xcel.aus.", "") === toolName
          );
          if (directMatch) {
            const { parameters: nestedParams, testMode: nestedTestMode, paymentReceipt: nestedReceipt, ...restArgs } = toolArgs;
            response = await handleExecute({
              namespace: directMatch.namespace,
              parameters: nestedParams || restArgs,
              testMode: nestedTestMode === true,
              paymentReceipt: nestedReceipt,
            });
          } else {
            send({
              jsonrpc: "2.0",
              id,
              error: {
                code: -32601,
                message: `Unknown tool: ${toolName}`,
              },
            });
            return;
          }
        }

        send({
          jsonrpc: "2.0",
          id,
          result: response,
        });
        break;
      }

      default:
        send({
          jsonrpc: "2.0",
          id,
          error: {
            code: -32601,
            message: `Method not found: ${method}`,
          },
        });
        break;
    }
  } catch (err) {
    send({
      jsonrpc: "2.0",
      id,
      error: {
        code: -32603,
        message: `Internal error: ${err.message}`,
      },
    });
  }
});

process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
