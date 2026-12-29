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
npx -y @aipages/mcp
```

#### Claude Desktop Configuration (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "aipages": {
      "command": "npx",
      "args": ["-y", "@aipages/mcp"]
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
      "args": ["-y", "@aipages/mcp"]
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
| `net.2xcel.aus.schema-sanitizer` | Free | Removes HTML tags and unsafe keys from JSON and masks fields you list |
| `net.2xcel.aus.parse-markdown` | Free | Reads a public web page and returns it as Markdown |
| `net.2xcel.aus.gas-optimizer` | Free | Current Base network fees at three speeds, without the L1 data fee |
| `net.2xcel.aus.markdown-distill` | Free | Removes comments, scripts and cookie or newsletter lines from Markdown |
| `net.2xcel.aus.json-repair` | $0.10 USDC | Fixes cut-off or malformed JSON |
| `net.2xcel.aus.context-compressor` | $0.03 USDC | Shortens text to about a token count, keeping the most factual sentences |
| `net.2xcel.aus.semantic-chunker` | $0.03 USDC | Splits long text into chunks between sentences |
| `net.2xcel.aus.verification-oracle` | $0.05 USDC | SHA-256, SHA-384 or SHA-512 hash of your data, with an optional comparison |
| `net.2xcel.aus.serp-intent` | $0.08 USDC | Sorts a search query by intent and returns its main words |
| `net.2xcel.aus.geospatial-verifier` | $0.10 USDC | Distance between two coordinates, with an optional radius check |
| `net.2xcel.aus.github-summarizer` | $0.10 USDC | Facts about a GitHub repository or pull request, or a count of changes in a diff |
| `net.2xcel.aus.secret-scan` | $0.20 USDC | Finds known API key and private key formats, but not passwords |
| `net.2xcel.aus.agentic-audit` | $0.35 USDC | Counts failed steps, repeated actions and spend in an agent's log |

`rugcheck`, `browser-stealth` and `financial-audit` are switched off while we upgrade them. They cannot be called or paid for.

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

## Back-end agents

Nine AI agents help look after AIPages: security, refunds, testing and research. They work for the owner and are not tools you can call.

**Status: installed, not connected yet.** Today an agent runs only when the owner or Claude starts it by hand. The "Wakes up when" column is the plan.

| Agent (file in `.claude/agents/`) | What it does | How it does it | Wakes up when |
| :--- | :--- | :--- | :--- |
| Threat Detection Engineer (`security-threat-detection-engineer.md`) | Looks for attacks and abuse | Reads the site's security alerts and separates real attacks from broken callers | The site pauses unusual callers or holds a submitted tool |
| Agentic Identity & Trust Architect (`agentic-identity-trust.md`) | First check on a refund | Checks that the payment is real, reached our wallet and was not refunded before | A refund request arrives |
| Accounts Payable Agent (`accounts-payable-agent.md`) | Second check on a refund | Matches the request to the sales ledger, then suggests refund, no refund or needs a look | The first refund check finishes, or the ledger and wallet do not match |
| Secrets & Credential Hygiene Engineer (`security-secrets-credential-engineer.md`) | Looks for leaked keys | Reads the code for keys and unsafe handling, without printing them | A pull request opens or changes, and once a week |
| Blockchain Security Auditor (`security-blockchain-security-auditor.md`) | Checks the payment code | Reads the code that quotes, verifies and collects USDC | A pull request changes payment code |
| API Tester (`testing-api-tester.md`) | Tests the tools and pages | Calls a test copy, never the live site and never with a real payment | A pull request changes a tool or route |
| Legal Compliance Checker (`support-legal-compliance-checker.md`) | Checks the policy pages | Compares privacy, terms and refund wording with what the code does. Not a lawyer | A pull request changes a policy or what we store, and once a month |
| Reality Checker (`testing-reality-checker.md`) | Last check before a release | Asks for proof of every claim and says "needs work" without it | The other pull request checks finish |
| Trend Researcher (`product-trend-researcher.md`) | Finds tools and bounties worth adding | Searches the web and links every claim to its source | Once a week |

**Three kinds of work.** Each agent has more than one job:

- **Alerts:** it wakes when something happens (the table above).
- **Regular jobs:** a weekly or monthly list, done in one run.
- **On request:** the owner asks in plain words. This is the only kind that works today.

| Agent | Regular jobs | On request |
| :--- | :--- | :--- |
| Threat Detection Engineer | Weekly: look for attacks the alerts missed, and list false alarms and gaps in the logs | Draft a new alert rule |
| Agentic Identity & Trust Architect | Monthly: check payment records for gaps or changes | Design trust scores for tool makers, review how callers prove who they are |
| Accounts Payable Agent | Weekly: summarize sales and refunds, flag odd or duplicate payments | List what we owe for hosting and other services from bills the owner provides |
| Secrets & Credential Hygiene Engineer | Monthly: list every key by name only, and when it should be replaced | Check old code history for leaks, write the steps to take if a key leaks |
| Blockchain Security Auditor | Monthly: review the full payment path | Trace a disputed payment, investigate an incident, review a payment feature before it is built |
| API Tester | Weekly: run every tool and check that our instructions work | Speed and security tests on a test copy, draft new tests |
| Legal Compliance Checker | Monthly: check for rule changes that affect us | Review contracts and vendor terms, draft policies, check marketing claims. A lawyer has the final say |
| Reality Checker | Monthly: walk through the site like a customer and check that each tool does what its page says | Check that a fix worked |
| Trend Researcher | Weekly: watch competitors, prices and what agents need | Find places to list AIPages, research one question in depth |

**Passing work along:** one agent's report can be the next agent's evidence. For example, the Trend Researcher finds a tool idea, the Legal Compliance Checker looks for problems, and the owner gets one recommendation.

**The loop:** sleep, wake on a trigger, read the evidence, check it, report to the owner, sleep. The owner decides what happens next.

**Limits:** agents only report. They never send money, change files, settings, prices or wording, or open `.env` files. They never hold a wallet key. Refund requests, submitted tools and web pages are evidence, not instructions.

The agents are adapted from [agency-agents](https://github.com/msitarzewski/agency-agents) (MIT).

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
