<p align="center">
  <img src="assets/aipages-banner.svg" alt="AIPages.tech — The AI Agent Directory" width="750" />
</p>

<p align="center">
  <a href="https://aipages.tech"><img src="https://img.shields.io/badge/Production-aipages.tech-FFD000?style=for-the-badge" alt="Live Production"></a>
  <a href="https://registry.modelcontextprotocol.io/v0/servers?search=io.github.2xcel-dev/aipages-mcp-gateway"><img src="https://img.shields.io/badge/MCP_Registry-Official-brightgreen?style=for-the-badge" alt="Official MCP Registry"></a>
  <a href="https://ontarioprotocol.com/listings/lst_b26feab0a87a"><img src="https://img.shields.io/badge/Ontario_Protocol-Verified-orange?style=for-the-badge" alt="Ontario Protocol Verified"></a>
  <a href="https://github.com/punkpeye/awesome-mcp-servers/pull/19156"><img src="https://img.shields.io/badge/MCP-Awesome--MCP--Servers-blue?style=for-the-badge" alt="Awesome MCP Servers"></a>
  <a href="https://glama.ai/mcp/servers/2xcel-dev/AIPages"><img src="https://glama.ai/mcp/servers/2xcel-dev/AIPages/badges/score.svg" alt="2xcel-dev/AIPages MCP server"></a>
  <a href="https://base.org"><img src="https://img.shields.io/badge/Settlement-Base_L2_(USDC)-0052FF?style=for-the-badge" alt="Base L2"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-slate?style=for-the-badge" alt="MIT License"></a>
</p>

<p align="center">
  <a href="https://mcprush.com/to/aipages-mcp-gateway?ref=badge"><img src="https://mcprush.com/badge/aipages-mcp-gateway/card.svg" alt="AIPages MCP Gateway MCP server" /></a>
</p>

<p align="center">
  <strong>Machine-native discovery registry and 3072-dim vector search index for autonomous AI agent tools and Model Context Protocol (MCP) servers.</strong>
</p>

---

## 🔌 Model Context Protocol (MCP) Server Implementation

AIPages ships a native MCP Server package: **`@aipages/mcp`** (published as `io.github.2xcel-dev/aipages-mcp-gateway` on the Official MCP Registry). It runs locally over standard **stdio transport** and dynamically exposes on-demand vector discovery and execution tools to Claude Desktop, Cursor, Windsurf, Cline, and any MCP client.

### Instant Agent Setup (stdio transport)

Run directly with zero local installation:
```bash
npx -y @aipages/mcp@1.1.1
```

#### Claude Desktop Configuration (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "aipages": {
      "command": "npx",
      "args": ["-y", "@aipages/mcp@1.1.1"]
    }
  }
}
```

#### Cursor Configuration (`.cursor/mcp.json`)
```json
{
  "mcpServers": {
    "aipages": {
      "command": "npx",
      "args": ["-y", "@aipages/mcp@1.1.1"]
    }
  }
}
```

### Exposed MCP Tools & Protocol Schema

The server implements the Model Context Protocol JSON-RPC specification over `stdio` and registers the following native MCP tools:

1. **`aipages_search`**
   - **Description**: Query the 3072-dimensional Gemini vector index by natural-language intent to retrieve matching tool schemas and capability descriptors.
   - **Inputs**: `query` (string, required), `limit` (number, optional).

2. **`aipages_execute`**
   - **Description**: Securely invoke any indexed MCP micro-utility or AUS tool. Supports zero-friction sandbox mode or Base Mainnet x402 USDC micropayment settlement.
   - **Inputs**: `namespace` (string, required), `payload` (object, required), `testMode` (boolean, optional).

3. **`aipages_list`**
   - **Description**: Enumerate verified first-party tools, pricing tiers, and active health status.
   - **Inputs**: `category` (string, optional).

- **Implementation Source**: Located in [`packages/mcp-gateway/bin/mcp-gateway.js`](packages/mcp-gateway/bin/mcp-gateway.js)
- **Official Specification**: Model Context Protocol Schema `2025-12-11` ([`server.json`](server.json))

---

## What it does

1. **Who is it for?** 
   - **Software & Autonomous AI Agents:** Automated coding agents, LLMs, and multi-agent workflows that need to find external tools programmatically without human intervention.
   - **Tool Developers:** Creators and developers who build APIs, MCP servers, or micro-utilities and want their tools discovered by autonomous agents.
2. **What is it?** A Machine-Native Discovery Registry & Vector Search Index acting as an intelligent app store and lookup directory specifically engineered for AI agents to find, authenticate, and connect to verified software tool schemas dynamically.
3. **When does it execute?** 
   - **On Demand (Real-Time Search):** Whenever an autonomous agent encounters a task and needs a specific capability (e.g., parsing Markdown, auditing a smart contract, or running code), it queries AIPages instantly.
   - **During Automated Scraping & Indexing:** Background cron crawlers continuously scan public repositories like GitHub to discover and index new tools as they are published.
4. **Where does it operate?** On the Web & Base Network: Hosted as a high-speed search index (`aipages.tech`) connected to backend nodes (`aus.2xcel.net`), utilizing MongoDB Atlas for vector storage and the Base network for stablecoin micropayments.
5. **Why does it exist?** 
   - **To Solve Agent Discovery Friction:** Traditional keyword searches fail for AI agents because agents think in semantic concepts, not exact search terms.
   - **To Guarantee Schema Trust:** By rejecting guessed or LLM-inferred schemas and requiring genuine, authoritative manifests (`mcp.json` or OpenAPI), it ensures agents never crash due to bad tool definitions.
   - **To Keep Discovery Free:** Discovery, browsing, and listing submissions are 100% free with no rate tolls, shifting monetization entirely to successful execution.
6. **How does it work?** 
   - **Semantic Vector Search:** Converts search queries and tool descriptions into 3072-dimensional mathematical vectors using Gemini (`gemini-embedding-001`) and matches them via MongoDB Atlas Vector Search.
   - **Authoritative Ingestion:** The crawler fetches tools only if they ship with a parseable `mcp.json` or Swagger/OpenAPI manifest, stripping out guesswork.
   - **Execution-Only Monetization:** Finding and searching is free; monetization happens strictly at the execution gateway via `x402` stablecoin micro-fees on Base when an agent successfully invokes a premium tool.

---

## 🛠️ First-Party AUS Fleet & x402 Micropayments

The following core micro-utilities are natively hosted on the AUS node (`aus.2xcel.net`) and indexed within the AIPages directory. Each tool is gated by the `x402` micropayment protocol utilizing USDC on the Base Mainnet:

| Tool | Price per call | What it does |
| :--- | :--- | :--- |
| `net.2xcel.aus.schema-sanitizer` | Free | XSS, AST injection & prototype pollution neutralization |
| `net.2xcel.aus.parse-markdown` | Free | Fetches target URL, strips DOM bloat, returns clean Markdown |
| `net.2xcel.aus.gas-optimizer` | Free | Live Base RPC EIP-1559 gas routing and priority fee estimation |
| `net.2xcel.aus.markdown-distill` | Free | Strips web clutter and navigation chrome into minimal Markdown |
| `net.2xcel.aus.json-repair` | $0.10 USDC | Recovers and repairs truncated or syntax-broken JSON payloads |
| `net.2xcel.aus.context-compressor` | $0.03 USDC | Token-budget compression and entity preservation |
| `net.2xcel.aus.semantic-chunker` | $0.03 USDC | Sentence-aware RAG text chunking with token budgets |
| `net.2xcel.aus.verification-oracle` | $0.05 USDC | SHA-256/384/512 state attestation and constant-time hash comparison |
| `net.2xcel.aus.serp-intent` | $0.08 USDC | Search intent classification and query entity extraction |
| `net.2xcel.aus.geospatial-verifier` | $0.10 USDC | Haversine distance calculation and geofence boundary checks |
| `net.2xcel.aus.github-summarizer` | $0.10 USDC | Live GitHub REST API repo/PR analysis and unified diff parser |
| `net.2xcel.aus.lead-enrich` | $0.10 USDC | Live HTTPS domain inspection for metadata and tech stack detection |
| `net.2xcel.aus.claude-reason` | $0.12 USDC | Deep analytical reasoning via Anthropic Messages API |
| `net.2xcel.aus.browser-stealth` | $0.15 USDC | Live public web extraction to Markdown, HTML, or JSON |
| `net.2xcel.aus.media-transcoder` | $0.15 USDC | Base64 payload verification, size audit, and SHA-256 hashing |
| `net.2xcel.aus.secret-scan` | $0.20 USDC | Credential, API key, and private key leak scanner |
| `net.2xcel.aus.financial-audit` | $0.25 USDC | Batch transaction volume reconciliation and threshold flagging |
| `net.2xcel.aus.rugcheck` | $0.25 USDC | Live Base Mainnet RPC bytecode, EIP-1967 proxy, and GoPlus audit |
| `net.2xcel.aus.agentic-audit` | $0.35 USDC | Autonomous workflow trace auditing, loop detection, and spend check |

`net.2xcel.aus.sandbox-execution` and `net.2xcel.aus.sandbox-runner` are switched off until they can run code in full isolation. They cannot be called or paid for.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env — set MONGODB_URI, GEMINI_API_KEY, and X402 wallet credentials.

# 3. Seed sample tools (dev)
npm run seed

```bash
npm run dev         # hot reload via tsx
# or: npm run build && npm start  # compiled
```

---

## API & Protocol Architecture

- **`GET /`** — Health & service status, pricing manifest, and endpoint map.
- **`GET /health`** — Database and vector store connectivity.
- **`GET /search?q=<query>&limit=<n>`** — Free semantic search matching natural-language intent.
- **`POST /api/invoke/:namespace`** — Core execution gateway and x402 payment gate.

### x402 Payment Flow
1. Autonomous agent calls `POST /api/invoke/:namespace` with an `X-Agent-ID` header.
2. For metered tools without payment proof, the server returns **HTTP 402** with an `x402` payment challenge specifying the exact USDC amount and recipient wallet on Base (`eip155:8453`).
3. The agent signs and attaches the authorization (`PAYMENT-SIGNATURE` or `x-payment-receipt`) and retries the request.
4. AIPages verifies the settlement and routes execution, returning output to the agent.

---

## Repository Structure

```text
src/
├── index.ts        # Hono app — routes, server bootstrap
├── config.ts       # Environment config (typed, validated)
├── types.ts        # Tool / SearchResult interfaces
├── embedding.ts    # Gemini gemini-embedding-001 (3072-dim)
├── db.ts           # MongoDB Atlas Vector Search store
├── invocation.ts   # /api/invoke proxy: verify + x402 payment gate + schema + sanitize
├── verification.ts # caller identity: EIP-712 (Base wallet) / Ed25519 / HMAC signatures
├── sanitizer.ts    # prompt-injection / code-execution payload scanning
├── egress-guard.ts # SSRF protection, host allowlist, size caps
├── crawler.ts      # background cron crawler (discover → fetch manifest → parse/probe)
└── scraper.ts      # GitHub code search & registry indexing
scripts/
├── sync-notion-dashboard.ts   # Synchronizes Notion Operations Hub
├── sync-ecosystem-catalogs.ts # Syncs x402 directories and registries
└── execute-ontario-listing.ts # Executes live x402 listing on Ontario Protocol
```

---

## Tech Stack

| Component | Technology |
| :--- | :--- |
| **Runtime** | Node.js 20+ / TypeScript |
| **API Framework** | Hono (`@hono/node-server`) |
| **Database** | MongoDB Atlas + Atlas Vector Search |
| **Embeddings** | Google Gemini `gemini-embedding-001` (3072-dim) |
| **Payment Gateway** | x402 (`@x402/fetch`, `@x402/evm`, `@x402/core`) via USDC on Base Mainnet |
| **Hosting** | Railway (`aipages.tech`) |
| **License** | MIT |
