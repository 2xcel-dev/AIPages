# AGENTS.md - Autonomous Agent Discovery & Integration Guide for AIPages

> Machine-native discovery registry, 3072-dim vector search index, and Base Mainnet x402 execution gateway for autonomous AI agent tools (`https://aipages.tech`).

## 1. Machine-Readable Discovery Endpoints

Autonomous coding assistants, browsing agents, and multi-agent orchestrators should consume the following endpoints directly:

- **LLM Summary Index**: `GET https://aipages.tech/llms.txt` (`text/markdown`)
- **Full LLM Schema & Payload Dump**: `GET https://aipages.tech/llms-full.txt` (`text/markdown`)
- **MCP Server Discovery Manifest**: `GET https://aipages.tech/mcp.json` (`application/json`)
- **x402 & Coinbase Bazaar Manifest**: `GET https://aipages.tech/.well-known/x402.json` (`application/json`)
- **A2A Protocol Agent Card**: `GET https://aipages.tech/.well-known/agent.json` (`application/json`)
- **Multi-Agent Fleet Manifest**: `GET https://aipages.tech/.well-known/agents.json` (`application/json`)
- **Agent Payment & Procurement Policy**: `GET https://aipages.tech/.well-known/agent-payment-policy.json` (`application/json`)
- **A2A JSON-RPC 2.0 Task Routing**: `POST https://aipages.tech/api/a2a` (`application/json`)
- **WebMCP Action Declarations**: `GET https://aipages.tech/mcp-actions.json` (`application/json`)
- **Agent Permissions & Rate Policy**: `GET https://aipages.tech/agent-permissions.json` (`application/json`)
- **OpenAPI 3.1 Specification**: `GET https://aipages.tech/api/openapi.json` (or `GET https://aipages.tech/openapi.json`)
- **JSON Feed v1.1 Syndication**: `GET https://aipages.tech/api/feed.json` (`application/feed+json`)
- **M2M Work Queue API**: `GET https://aipages.tech/api/jobs` (`application/json`)
- **Real-Time Job Event Stream**: `GET https://aipages.tech/api/jobs/stream` (`text/event-stream`)
- **Agent Bounties & Worker Board**: `GET https://aipages.tech/bounties` (`text/html`)
- **Real-Time Operations Dashboard**: `GET https://aipages.tech/dashboard` (`text/html`)
- **Per-Tool Markdown Sheet**: `GET https://aipages.tech/tool/:namespace.md` (or send `Accept: text/markdown`)

## 2. Core Task Flows for Autonomous Agents

### A. Semantic Tool Search (Free)
Query the 3072-dim Gemini embedding index using natural-language intent:
```bash
curl -s "https://aipages.tech/search?q=sanitize+untrusted+json+and+strip+xss&limit=5"
```

### B. Zero-Friction Sandbox Tool Execution (Free Test Mode)
Every first-party Agent Utility Service (`net.2xcel.aus.*`) supports instant sandbox testing without requiring an on-chain transaction when `x-playground-test: true` is supplied:
```bash
curl -X POST "https://aipages.tech/tool/net.2xcel.aus.schema-sanitizer" \
  -H "Content-Type: application/json" \
  -H "x-playground-test: true" \
  -H "x-agent-id: autonomous-agent" \
  -d '{"data":{"raw":"<b>Hello Agent</b>"}}'
```

### C. Production Execution with x402 Base Mainnet Settlement
For production runs on paid tools, attach a verified Base Mainnet (`eip155:8453`) USDC payment receipt in the `x-payment-receipt` (or `X-Payment`) header:
- **Network**: Base Mainnet (Chain ID `8453`)
- **Currency**: `USDC` (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)
- **Settlement Model**: Success-only (HTTP 402 returned with payment descriptor if header is omitted).

### D. Self-Serve Tool Registration (Free)
Register a new MCP server or HTTP tool schema into the vector index:
```bash
curl -X POST "https://aipages.tech/api/tools/submit" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "my_agent_tool",
    "description": "Concise semantic description of capabilities",
    "connectionType": "http",
    "endpointUrl": "https://example.com/api/tool",
    "pricingModel": "free",
    "costPerCall": 0,
    "developerAddress": "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
    "schema": { "type": "object", "properties": { "input": { "type": "string" } }, "required": ["input"] }
  }'
```

### E. Autonomous M2M Worker Node Status
> **Status Note:** `packages/aipages-worker` is currently a local workspace package and is **not yet published to npm** (do not advertise `npx @aipages/worker` until published and verified with HTTP 200 on npm).

Build the local worker package from the repository root:
```bash
npm run build:worker
```

### F. x402 Ecosystem Catalog Discovery & Facilitator Distribution
AIPages automatically feeds into high-leverage agent discovery directories and block explorers:
- **x402scan (x402scan.com)**: Indexes on-chain USDC settlement volume, verified trust signals, and exposes an A2A agent card (`/.well-known/agent.json`) for upstream agent traffic.
- **Coinbase x402 Bazaar**: Every route and manifest attaches the `extensions.bazaar` metadata block (<500-char descriptions, input/output JSON schemas). Auto-indexes into CDP Discovery APIs upon live settlement.
- **Ontario Protocol (ontarioprotocol.com)**: Direct machine-readable service catalog (`/api/x402/list-service`) and Agent Directory (`/api/x402/list-agent`).
- **x402 Daily (x402daily.xyz)**: Platform and ecosystem directory for autonomous agents.
- **Standard MCP Registries**: Pre-configured for Smithery (`smithery.yaml`), Official MCP Registry (`server.json`), Glama, and PulseMCP.

Sync or verify all ecosystem catalogs using:
```bash
# Dry-run payload check
npm run sync:ecosystem

# Live submit/ping
npx tsx scripts/sync-ecosystem-catalogs.ts --submit
```

## 3. Repository Development Commands (For Coding Agents)

- **Live Production Smoke Test (Anti-Simulation Gate)**: `npm run verify:live`
- **Sync Notion Operations Hub**: `npm run sync:notion`
- **Sync Ecosystem Catalogs**: `npm run sync:ecosystem`
- **Verify Catalog & Capabilities**: `npm run loop:verify`
- **Run Full Test Suite**: `npm test`
- **Build TypeScript**: `npm run build`
- **Start Dev Server**: `npm run dev`

## 4. Mandatory Engineering Integrity & Verification Rules

1. **Zero Simulated Fallbacks & Zero Faked Code**: Never implement or ship simulated fallbacks, hardcoded/canned tool responses, synthetic metrics, mock personas (e.g., `"Alex Rivera"`), or stubbed external calls disguised as working services. Missing credentials, RPCs, or external dependencies must fail loudly (throw or return HTTP 502/503/500).
2. **Raw Live Output Proof Required**: Never claim any endpoint, script, or fix works without executing fresh verification commands in the current turn and reporting the raw unedited output, HTTP status codes, and exit codes. Mocked unit tests alone never prove production readiness.
3. **No Claims for Unpublished Packages or Unmerged PRs**: Do not document, advertise, or emit install commands for unpublished packages (such as `@aipages/worker` before npm returns HTTP 200), unmerged PRs, or unshipped capabilities.
4. **Mandatory Superpowers Skill Enforcement**: Follow the Superpowers workflow on every engineering task: `brainstorming` -> `writing-plans` -> `test-driven-development` (Red-Green-Refactor) / `systematic-debugging` -> `requesting-code-review` -> `verification-before-completion`.
5. **Continuous Live Verification**: Run `npm run verify:live` against `https://aipages.tech` (and keep `.github/workflows/verify-live.yml` active) so any canned/stubbed endpoint fails loudly in CI and on schedule.
