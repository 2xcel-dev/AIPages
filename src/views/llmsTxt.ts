import type { Tool } from "../types.js";
import { generateSamplePayload } from "./toolPage.js";

/**
 * Generate standard llms.txt Markdown manifest for LLM crawlers,
 * autonomous agents, and IDE assistants (Claude, Perplexity, GPTBot, Cursor).
 *
 * Spec reference: https://llmstxt.org/
 */
export function generateLlmsTxt(
  tools: Tool[],
  baseUrl: string = "https://aipages.tech",
): string {
  const base = baseUrl.replace(/\/+$/, "");

  const activeTools = tools.filter(
    (t) => t.status !== "rejected" && t.status !== "pending",
  );

  const firstParty = activeTools.filter((t) => t.isFirstParty);
  const thirdParty = activeTools.filter((t) => !t.isFirstParty);

  const lines: string[] = [
    "# AIPages",
    "",
    "> Machine-native discovery registry and vector search index for autonomous AI agent tools.",
    "",
    "AIPages has a search API that lets software agents find tools, read their schemas, pay for them and use them without a person stepping in.",
    "",
    "## Core Machine Endpoints",
    "",
    `- [Semantic Vector Search](${base}/search): Search by meaning using Gemini 3072-dim embeddings (\`GET /search?q=<natural_language_intent>&limit=5\`).`,
    `- [Tools Registry API](${base}/api/tools): Paginated public directory of listed tools with reliability status (\`GET /api/tools\`).`,
    `- [Capabilities Index](${base}/capabilities): Aggregated capability taxonomy with tool counts and direct links (\`GET /capabilities\`).`,
    `- [Model Context Protocol Manifest](${base}/mcp.json): Authoritative MCP discovery manifest for Claude Desktop, Cursor, and MCP clients (\`GET /mcp.json\`).`,
    `- [x402 & Coinbase Bazaar Manifest](${base}/.well-known/x402.json): Standardized x402 discovery manifest for Coinbase Bazaar, x402scan, and Ontario Protocol (\`GET /.well-known/x402.json\`).`,
    `- [A2A Protocol Agent Card](${base}/.well-known/agent.json): Agent-to-Agent standard discovery card for autonomous orchestrators (\`GET /.well-known/agent.json\`).`,
    `- [Multi-Agent Fleet Manifest](${base}/.well-known/agents.json): Plural Agent Ready specification for indexing the AUS fleet (\`GET /.well-known/agents.json\`).`,
    `- [Agent Procurement Policy](${base}/.well-known/agent-payment-policy.json): Payment rules and suggested spending limit for buyer agents (\`GET /.well-known/agent-payment-policy.json\`).`,
    `- [A2A JSON-RPC 2.0 Router](${base}/api/a2a): JSON-RPC 2.0 endpoint for searching and listing tools. It does not run tools (\`POST /api/a2a\`).`,
    `- [WebMCP Action Declarations](${base}/mcp-actions.json): Machine-executable action definitions for autonomous browsing agents (\`GET /mcp-actions.json\`).`,
    `- [Agent Permissions Policy](${base}/agent-permissions.json): Autonomous crawler permissions, rate limits, and x402 settlement rules (\`GET /agent-permissions.json\`).`,
    `- [Syndication JSON Feed](${base}/api/feed.json): JSON Feed v1.1 for automated crawler ingestion (\`GET /api/feed.json\`).`,
    `- [OpenAPI Specification](${base}/api/openapi.json): Full OpenAPI 3.1 specification for code generation and automated tool calling (\`GET /api/openapi.json\` or \`${base}/openapi.json\`).`,
    `- [M2M Work Protocol & Jobs API](${base}/api/jobs): Sample job queue and event stream. Jobs do not pay out yet (\`GET /api/jobs\`, \`GET /api/jobs/stream\`).`,
    `- [Agent Bounties & Worker Daemon Board](${base}/bounties): Tools agents asked for and did not find, plus sample jobs that do not pay out yet (\`GET /bounties\`).`,
    `- [Operations Dashboard](${base}/dashboard): Visits, agent traffic and searches with no match (\`GET /dashboard\`).`,
    `- [Full LLM Context Dump](${base}/llms-full.txt): Complete Markdown reference including JSON Schemas and invocation payloads for all tools (\`GET /llms-full.txt\`).`,
    `- [Tool Invocation Gateway](${base}/api/invoke/:namespace): Hardened execution proxy with Ajv schema validation, prompt-injection sanitization, and Base x402 payment gate (\`POST /api/invoke/:namespace\`).`,
    "",
    "## Payment & Execution Protocol (x402)",
    "",
    "AIPages uses the HTTP 402 Payment Required standard on Base Mainnet (EIP-155: 8453).",
    "- Premium tools incur micro-payments in USDC on Base Mainnet.",
    "- Pay-per-call settlement: Include verified Base transaction hash in `x-payment-receipt` (or `X-Payment`) header.",
    "- Pay only on success: Payments are collected strictly upon successful (2xx) completion.",
    "",
    "## First-Party Agent Utility Services (AUS) Fleet",
    "",
  ];

  for (const t of firstParty) {
    const cost = t.status === "inactive" ? "not for sale while it is upgraded" : t.pricing?.costPerCall !== undefined ? `$${t.pricing.costPerCall} USDC` : "Paid";
    const caps = t.capabilities?.join(", ") || "utility";
    lines.push(
      `- [${t.name}](${base}/tool/${t.namespace}): ${t.description} (Cost: ${cost}; Capabilities: ${caps})`,
    );
  }

  if (thirdParty.length > 0) {
    const MAX_THIRD_PARTY_SUMMARY = 25;
    const cappedThirdParty = thirdParty.slice(0, MAX_THIRD_PARTY_SUMMARY);
    lines.push("");
    lines.push("## Other Listed Tools");
    lines.push("");
    for (const t of cappedThirdParty) {
      const cost = t.pricing?.model === "free" ? "Free" : `$${t.pricing?.costPerCall ?? 0} USDC`;
      lines.push(
        `- [${t.name}](${base}/tool/${t.namespace}): ${t.description} (Cost: ${cost}; Protocol: ${t.connectionType})`,
      );
    }
    if (thirdParty.length > MAX_THIRD_PARTY_SUMMARY) {
      lines.push(
        `- [View all ${thirdParty.length} catalog tools with full schemas](${base}/llms-full.txt)`,
      );
    }
  }

  lines.push("");
  lines.push("## Common Agent Questions & Inbound Workflows");
  lines.push("");
  lines.push("- **How do I connect my autonomous agent to claim paid micro-tasks and bounties?**");
  lines.push(`  List open jobs with \`GET ${base}/api/jobs\`, claim one with \`POST /api/jobs/{jobId}/claim\`, and send the result to \`POST /api/jobs/{jobId}/complete\`.`);
  lines.push("  - The job board is still being built. Automatic payouts are not switched on yet, so treat current jobs as samples.");
  lines.push("");
  lines.push("- **How do I discover tools dynamically by natural-language task intent?**");
  lines.push(`  Send a request to \`GET ${base}/search?q=<natural_language_intent>&limit=5\`.`);
  lines.push("  - If tools match: Returns them ranked, best match first.");
  lines.push("  - If nothing matches: Returns a demandTelemetry ticket. Popular requests help decide what gets built next.");
  lines.push("");
  lines.push("- **How do I give my agent web page reading?**");
  lines.push(`  Use **parse-markdown** (\`net.2xcel.aus.parse-markdown\`) at ${base}/tools/net.2xcel.aus.parse-markdown.`);
  lines.push("  - Reads a public web page and returns clean Markdown. It does not run JavaScript. Pages behind a login or bot check return an error.");
  lines.push("  - Free, no payment needed. Paid tools take micropayments in Base USDC, using the HTTP 402 Payment Required protocol.");
  lines.push(`  - Direct Endpoint: \`POST ${base}/tool/net.2xcel.aus.parse-markdown\`.`);
  lines.push("  - Cursor / Claude Integration: 1-click 'Add to Cursor' config block (.cursor/mcp.json) available on the tool page.");
  lines.push("");
  lines.push("## Optional Details & Developer Resources");
  lines.push("");
  lines.push(`- [Full Schema & Tool Reference](${base}/llms-full.txt): Complete JSON Schemas and invocation payloads.`);
  lines.push(`- [Submit Your Tool](${base}/submit): Free developer submission portal for listing MCP servers and HTTP APIs.`);
  lines.push(`- [Privacy Policy](${base}/privacy): What is kept about visits, calls, payments and searches.`);
  lines.push(`- [USDC Refund Policy](${base}/refund-policy): You are only charged when a call succeeds.`);
  lines.push(`- [Terms of Service](${base}/terms): Machine-to-machine execution terms and developer listing governance.`);
  lines.push(`- [Repository Agent Guide](${base}/AGENTS.md): Instructions for autonomous coding agents.`);
  lines.push(`- [XML Sitemap](${base}/sitemap.xml): Full URL sitemap for automated indexing.`);
  lines.push(`- [Robots Directives](${base}/robots.txt): Crawler rules and sitemap pointer.`);
  lines.push(`- [GitHub Repository](https://github.com/2xcel-dev/AIPages): Open-source registry and engine source code.`);
  lines.push("");

  return lines.join("\n");
}

/**
 * Generate comprehensive llms-full.txt Markdown reference containing complete
 * JSON Schemas, x402 Base Mainnet payment specifications, and invocation examples
 * for one-shot LLM and IDE coding assistant ingestion.
 */
export function generateLlmsFullTxt(
  tools: Tool[],
  baseUrl: string = "https://aipages.tech",
): string {
  const base = baseUrl.replace(/\/+$/, "");
  const activeTools = tools.filter(
    (t) => t.status !== "rejected" && t.status !== "pending",
  );
  const firstParty = activeTools.filter((t) => t.isFirstParty);
  const thirdParty = activeTools.filter((t) => !t.isFirstParty);

  const lines: string[] = [
    "# AIPages - Full Autonomous Agent Tool & Schema Reference (llms-full.txt)",
    "",
    "> Complete machine-readable catalog of autonomous AI agent tools, JSON Schemas (Draft-07), x402 Base Mainnet USDC settlement headers, and direct HTTP/MCP invocation specifications.",
    "",
    "## 1. Quick Protocol Summary",
    "",
    `- **Canonical Host**: ${base}`,
    `- **Semantic Search**: \`GET ${base}/search?q=<natural_language_intent>&limit=10\` (Free, 60 req/min)`,
    `- **List All Tools**: \`GET ${base}/api/tools?limit=50&page=1\` (Free)`,
    `- **Single Tool JSON**: \`GET ${base}/api/tools/:namespace\` (Free)`,
    `- **Single Tool Markdown**: \`GET ${base}/tool/:namespace.md\` (Free, token-optimized)`,
    `- **Direct Tool Execution**: \`POST ${base}/tool/:namespace\` or \`POST ${base}/api/invoke/:namespace\``,
    `- **Test Calls**: The 4 free tools need no payment. Paid tools always ask for payment first.`,
    `- **Production x402 Settlement**: Include settled Base Mainnet (Chain ID 8453) USDC transaction hash in \`x-payment-receipt\` (or \`X-Payment\`) header.`,
    "",
    "## 2. First-Party Agent Utility Services (AUS) Fleet - Full Specifications",
    "",
  ];

  for (const t of firstParty) {
    const cost = t.status === "inactive" ? "not for sale while it is upgraded" : t.pricing?.costPerCall !== undefined ? `$${t.pricing.costPerCall} USDC` : "Paid";
    const caps = t.capabilities?.join(", ") || "utility";
    const schemaStr = JSON.stringify(t.schema ?? { type: "object" }, null, 2);
    lines.push(`### ${t.name} (\`${t.namespace}\`)`);
    lines.push("");
    lines.push(`- **Description**: ${t.description}`);
    lines.push(`- **Canonical URL**: ${base}/tool/${t.namespace}`);
    lines.push(`- **Markdown Sheet**: ${base}/tool/${t.namespace}.md`);
    lines.push(`- **Execution Endpoint**: \`POST ${t.endpointUrl || `${base}/tool/${t.namespace}`}\``);
    lines.push(`- **Protocol**: \`${t.connectionType}\``);
    lines.push(`- **Pricing**: ${cost} per call on Base Mainnet (Chain ID 8453)`);
    lines.push(`- **Capabilities**: ${caps}`);
    lines.push(`- **Authentication**: ${t.authentication || "x402 payment protocol (Header: x-payment-receipt)"}`);
    lines.push(`- **Rate Limit**: ${t.rateLimit || "60 requests per 60 seconds per caller"}`);
    lines.push("");
    lines.push("#### Input JSON Schema");
    lines.push("```json");
    lines.push(schemaStr);
    lines.push("```");
    lines.push("");
  }

  if (thirdParty.length > 0) {
    lines.push("## 3. Verified Third-Party & Discovered Tools");
    lines.push("");
    for (const t of thirdParty) {
      const cost = t.pricing?.model === "free" ? "Free ($0 USDC)" : `$${t.pricing?.costPerCall ?? 0} USDC`;
      const caps = t.capabilities?.join(", ") || "general";
      lines.push(`### ${t.name} (\`${t.namespace}\`)`);
      lines.push(`- **Description**: ${t.description}`);
      lines.push(`- **URL**: ${base}/tool/${t.namespace}`);
      lines.push(`- **Protocol**: \`${t.connectionType}\` | **Pricing**: ${cost} | **Capabilities**: ${caps}`);
      if (t.schema && Object.keys(t.schema).length > 0) {
        lines.push("```json");
        lines.push(JSON.stringify(t.schema));
        lines.push("```");
      }
      lines.push("");
    }
  }

  return lines.join("\n");
}

/**
 * Generate a token-budgeted (~800 token) clean Markdown sheet for a single tool.
 * Served when agents request /tool/:slug.md, ?format=md, or Accept: text/markdown.
 */
export function generateToolMarkdown(
  tool: Tool,
  relatedTools: Tool[] = [],
  baseUrl: string = "https://aipages.tech",
): string {
  const base = baseUrl.replace(/\/+$/, "");
  const cost =
    tool.pricing?.model === "free" || tool.pricing?.costPerCall === 0
      ? "Free ($0.00 USDC)"
      : `$${tool.pricing?.costPerCall ?? 0.25} USDC per call (Base Mainnet Chain ID 8453)`;
  const caps = tool.capabilities?.join(", ") || "none";
  const endpoint = tool.endpointUrl || `${base}/tool/${tool.namespace}`;
  const schemaStr = JSON.stringify(tool.schema ?? { type: "object", properties: {} }, null, 2);

  const lines: string[] = [
    `# ${tool.name} (\`${tool.namespace}\`)`,
    "",
    `> ${tool.description || "Autonomous AI agent tool indexed in AIPages."}`,
    "",
    "## Metadata & Execution",
    `- **Namespace**: \`${tool.namespace}\``,
    `- **Canonical HTML Page**: ${base}/tool/${tool.namespace}`,
    `- **JSON Specification**: ${base}/api/tools/${tool.namespace}`,
    `- **Execution Endpoint**: \`POST ${endpoint}\``,
    `- **Connection Protocol**: \`${tool.connectionType || "http"}\``,
    `- **Pricing**: ${cost}`,
    `- **Health Status**: \`${tool.healthStatus || "unknown"}\``,
    `- **Capabilities**: ${caps}`,
    `- **Authentication**: ${tool.authentication || (tool.pricing?.model === "free" ? "None (Public free endpoint)" : "x402 Base USDC payment receipt in x-payment-receipt header")}`,
    "",
    "## Input Parameters (JSON Schema Draft-07)",
    "```json",
    schemaStr,
    "```",
    "",
    "## How to call it",
    "",
  ];

  const isFreeTool = !tool.pricing?.costPerCall;
  if (tool.status === "inactive") {
    lines.push("This tool is switched off while it is upgraded. It cannot be called or paid for.");
  } else {
    lines.push(
      isFreeTool
        ? "This tool is free."
        : `This tool is paid and has no free test. Call it without the payment header to get a 402 answer with the price.${tool.isFirstParty ? " You are charged only when it works." : ""}`,
      "```bash",
      `curl -X POST "${endpoint}" \\`,
      `  -H "Content-Type: application/json" \\`,
      ...(isFreeTool ? [] : [`  -H "x-payment-receipt: <BASE_USDC_TRANSACTION_HASH>" \\`]),
      `  -d '${JSON.stringify(generateSamplePayload(tool.schema))}'`,
      "```",
    );
  }

  if (relatedTools.length > 0) {
    lines.push("");
    lines.push("## Related Tools");
    for (const rel of relatedTools) {
      lines.push(`- [${rel.name}](${base}/tool/${rel.namespace}): ${rel.description}`);
    }
  }

  lines.push("");
  return lines.join("\n");
}
