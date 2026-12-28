/**
 * Authoritative First-Party Agent Utility Services (AUS) Fleet Definitions.
 *
 * All services are hosted on the canonical gateway: https://aipages.tech
 * Monetized via x402 payment protocol on Base Mainnet.
 * All health statuses are explicitly "unknown" (unverified) until probed by
 * the background health worker, guaranteeing reliability resolves to "unchecked".
 */
import type { Tool, ConnectionType } from "../types.js";

export const AUS_DEVELOPER_ADDRESS = "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b";
export const AUS_BASE_URL = "https://aipages.tech";
export const AUS_STANDARD_RATE_LIMIT = "60 requests per 60 seconds per caller";
export const AUS_AUTH_SPEC =
  "x402 payment protocol (Header: x-payment-receipt; Token: USDC on Base Mainnet; Recipient: 0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b)";
export const AUS_PROTOCOL_DETAILS =
  "HTTP POST, 2MB JSON body limit, express-rate-limit, in-memory anti-replay receipt caching";

/**
 * status "inactive" = switched off while we upgrade it: shown with a banner, never payable.
 * status "rejected" = pulled: shown nowhere, never payable.
 * shortcut: a saved "rejected" listing stays hidden, so bringing one back also needs its saved status changed.
 */
export const CANONICAL_AUS_TOOLS: Omit<Tool, "embedding" | "updatedAt">[] = [
  {
    namespace: "net.2xcel.aus.schema-sanitizer",
    name: "schema_sanitizer",
    description:
      "Agent Utility Service (AUS) Schema Sanitizer: Cleans a JSON object. Removes HTML tags from text, rewrites field names as lowercase_with_underscores, masks the fields you list, and drops unsafe keys such as __proto__. Text between removed tags is kept.",
    schema: {
      type: "object",
      properties: {
        data: { type: "object", description: "JSON payload to inspect, sanitize, and normalize" },
        rules: {
          type: "object",
          description: "Sanitization options",
          properties: {
            stripHtml: { type: "boolean", default: true, description: "Strip HTML/XSS tags from strings" },
            maskFields: { type: "array", items: { type: "string" }, description: "Keys to redact or mask" },
          },
        },
      },
      required: ["data"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/schema-sanitizer`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["schema-sanitization", "data-cleaning", "json-normalization"],
    pricing: {
      model: "free",
      costPerCall: 0,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.financial-audit",
    name: "financial_audit",
    description:
      "[UPGRADING, disabled, not payable] Agent Utility Service (AUS) Financial Audit: Being rebuilt. Meant to total a batch of transactions and flag unusual ones.",
    schema: {
      type: "object",
      properties: {
        transactions: {
          type: "array",
          description: "Batch of transaction records to reconcile",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              amount: { type: "number" },
              type: { type: "string", enum: ["credit", "debit"] },
              category: { type: "string" },
              risk_score: { type: "number" },
            },
            required: ["id", "amount"],
          },
        },
        threshold: {
          type: "number",
          description: "Flagging threshold ceiling for transaction volume / risk (default: 10000)",
        },
      },
      required: ["transactions"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/financial-audit`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "inactive",
    isFirstParty: true,
    capabilities: ["financial-audit", "ledger-verification", "compliance"],
    pricing: {
      model: "paid",
      costPerCall: 0.25,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.verification-oracle",
    name: "verification_oracle",
    description:
      "Agent Utility Service (AUS) Verification Oracle: Returns the SHA-256, SHA-384 or SHA-512 hash of your data and can compare it with a hash you expect. Keep JSON fields in the same order, because a different order gives a different hash.",
    schema: {
      type: "object",
      properties: {
        data: { description: "Text or JSON object to hash" },
        expected_hash: { type: "string", description: "Optional expected hex hash to compare against" },
        algorithm: { type: "string", default: "sha256", description: "Cryptographic hash algorithm (default: sha256)" },
      },
      required: ["data"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/verification-oracle`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["verification-oracle", "integrity-hashing"],
    pricing: {
      model: "paid",
      costPerCall: 0.05,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.geospatial-verifier",
    name: "geospatial_verifier",
    description:
      "Agent Utility Service (AUS) Geospatial Verifier: Haversine distance calculation between two coordinates, in kilometers and miles, with an optional check that they are within a set radius (geofence) of each other.",
    schema: {
      type: "object",
      properties: {
        origin: {
          type: "object",
          properties: { lat: { type: "number" }, lng: { type: "number" } },
          required: ["lat", "lng"],
          description: "Origin coordinates (lat, lng)",
        },
        destination: {
          type: "object",
          properties: { lat: { type: "number" }, lng: { type: "number" } },
          required: ["lat", "lng"],
          description: "Destination coordinates (lat, lng)",
        },
        max_radius_km: {
          type: "number",
          description: "Optional geofence boundary radius threshold in kilometers",
        },
      },
      required: ["origin", "destination"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/geospatial-verifier`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["geospatial", "coordinate-validation", "boundary-check"],
    pricing: {
      model: "paid",
      costPerCall: 0.1,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.sandbox-execution",
    name: "sandbox_execution",
    description:
      "[NON-FUNCTIONAL, disabled, not payable] Agent Utility Service (AUS) Sandbox Execution: Secure, isolated Node.js vm execution sandbox with configurable execution timeouts, strict context isolation, and CPU protection.",
    schema: {
      type: "object",
      properties: {
        code: {
          type: "string",
          maxLength: 5000,
          description: "JavaScript source code to execute inside isolated VM context",
        },
        context_data: { type: "object", description: "Input variables and parameters mapped to sandbox input" },
        timeout_ms: {
          type: "integer",
          maximum: 5000,
          default: 1000,
          description: "Execution timeout ceiling in milliseconds (1000-3000ms enforced)",
        },
      },
      required: ["code"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/sandbox-execution`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "rejected",
    isFirstParty: true,
    capabilities: ["sandbox-execution", "code-eval", "secure-runtime"],
    pricing: {
      model: "paid",
      costPerCall: 0.15,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.claude-reason",
    name: "claude_reason",
    description:
      "[NON-FUNCTIONAL, disabled, not payable] Agent Utility Service (AUS) Claude Reason Engine: Deep analytical reasoning, chain-of-thought verification, and multi-step inference powered by Claude Opus 5.",
    schema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "Analytical prompt or problem query for reasoning engine" },
        system_instruction: { type: "string", description: "System persona or constraints for the inference session" },
      },
      required: ["prompt"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/claude-reason`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "rejected",
    isFirstParty: true,
    capabilities: ["claude-reason", "deep-inference", "logical-analysis"],
    pricing: {
      model: "paid",
      costPerCall: 0.12,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.media-transcoder",
    name: "media_transcoder",
    description:
      "[NON-FUNCTIONAL, disabled, not payable] Agent Utility Service (AUS) Media Transcoder: MIME format analysis, byte size verification, payload hashing, and base64/URI media inspection.",
    schema: {
      type: "object",
      properties: {
        data_uri: { type: "string", description: "Data URI string (data:image/...;base64,...)" },
        base64_data: { type: "string", description: "Raw base64 encoded media buffer" },
        mime_type: { type: "string", description: "Expected or fallback MIME type (default: application/octet-stream)" },
        target_format: { type: "string", description: "Target conversion or transcoded format (e.g., webp, png)" },
      },
      required: [],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/media-transcoder`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "rejected",
    isFirstParty: true,
    capabilities: ["media-transcoder", "format-conversion", "asset-optimization"],
    pricing: {
      model: "paid",
      costPerCall: 0.15,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.agentic-audit",
    name: "agentic_audit",
    description:
      "Agent Utility Service (AUS) Agentic Audit: Reads the list of agent steps you send. Counts steps marked FAILED or carrying an error, actions repeated more than twice, and total cost against a budget, then gives a simple health score. It reports problems and does not stop the agent.",
    schema: {
      type: "object",
      properties: {
        agent_id: { type: "string", description: "Unique identifier of the autonomous agent being audited" },
        steps: {
          type: "array",
          description: "Array of workflow execution steps",
          items: {
            type: "object",
            properties: {
              step: { type: "integer" },
              action: { type: "string" },
              status: { type: "string" },
              cost: { type: "number" },
              latency_ms: { type: "number" },
            },
            required: ["step", "action"],
          },
        },
        budget_limit: { type: "number", description: "Optional budget ceiling to check cumulative execution cost against" },
      },
      required: ["steps"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/agentic-audit`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["agentic-audit", "behavior-trace", "agent-eval"],
    pricing: {
      model: "paid",
      costPerCall: 0.35,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.parse-markdown",
    name: "parse_markdown",
    description:
      "Agent Utility Service (AUS) Web Extraction: Reads a public web page and returns it as Markdown. Removes scripts, menus, headers, footers and common ad and cookie blocks. Does not run JavaScript and cannot read pages behind a login.",
    schema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "Target webpage URL to scrape and parse into clean Markdown",
        },
      },
      required: ["url"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/parse-markdown`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["web-scraping", "markdown-extraction", "content-cleaning", "token-optimization"],
    pricing: {
      model: "free",
      costPerCall: 0,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.serp-intent",
    name: "serp_intent",
    description:
      "Agent Utility Service (AUS) Search Intent: Sorts a search query into informational, commercial, navigational or transactional by matching keywords, and returns the main words in it. Does not fetch live search results.",
    schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query or natural-language topic to evaluate" },
        locale: { type: "string", default: "en-US", description: "Target geographic and language locale" },
        depth: { type: "string", enum: ["brief", "standard", "deep"], default: "standard", description: "Intent extraction analysis depth" },
      },
      required: ["query"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/serp-intent`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["intent-extraction", "keyword-extraction"],
    pricing: {
      model: "paid",
      costPerCall: 0.08,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.rugcheck",
    name: "rugcheck",
    description:
      "[UPGRADING, disabled, not payable] Agent Utility Service (AUS) EVM Smart Contract Risk Auditor: Being rebuilt. Meant to look for warning signs in a token contract on Base.",
    schema: {
      type: "object",
      properties: {
        contractAddress: { type: "string", description: "EVM contract hex address to audit (e.g. 0x...)" },
        chainId: { type: "integer", default: 8453, description: "EVM chain ID (default: 8453 for Base Mainnet)" },
        checkBytecodeOnly: { type: "boolean", default: false, description: "Skip RPC heuristics and inspect raw bytecode only" },
      },
      required: ["contractAddress"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/rugcheck`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "inactive",
    isFirstParty: true,
    capabilities: ["smart-contract", "security-audit", "base-network", "risk-scoring"],
    pricing: {
      model: "paid",
      costPerCall: 0.25,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.gas-optimizer",
    name: "gas_optimizer",
    description:
      "Agent Utility Service (AUS) Base Gas Fees: Reads the latest Base block and returns current EIP-1559 fees at three speeds, with an estimated cost in ETH and US dollars. The L1 data fee is not included, and wait times are rough guides.",
    schema: {
      type: "object",
      properties: {
        urgency: {
          type: "string",
          enum: ["immediate", "standard", "economy"],
          default: "standard",
          description: "Target execution speed and block latency requirement",
        },
        estimatedGasUnits: {
          type: "integer",
          default: 21000,
          description: "Estimated execution gas units for target transaction",
        },
        includeL1DataFee: {
          type: "boolean",
          default: true,
          description: "Has no effect yet: the L1 data fee is not included in the estimate",
        },
      },
      required: [],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/gas-optimizer`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["gas-routing", "base-network", "congestion-analysis", "fee-optimization"],
    pricing: {
      model: "free",
      costPerCall: 0,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.sandbox-runner",
    name: "sandbox_runner",
    description:
      "[NON-FUNCTIONAL, disabled, not payable] Agent Utility Service (AUS) Secure Micro-VM Code Execution: Isolated multi-runtime micro-VM sandbox supporting Python, TypeScript, and JavaScript with memory bounds, timeouts, and zero-trust sandboxing.",
    schema: {
      type: "object",
      properties: {
        runtime: {
          type: "string",
          enum: ["python", "typescript", "javascript"],
          default: "typescript",
          description: "Target runtime environment",
        },
        code: {
          type: "string",
          description: "Source code to execute inside micro-VM container",
        },
        entrypoint: {
          type: "string",
          description: "Optional function or entry script name",
        },
        timeoutMs: {
          type: "integer",
          default: 2000,
          maximum: 5000,
          description: "Maximum execution time in milliseconds (ceiling 5000ms)",
        },
        memoryLimitMb: {
          type: "integer",
          default: 128,
          description: "Memory allocation ceiling in megabytes",
        },
        allowNetwork: {
          type: "boolean",
          default: false,
          description: "Enable restricted egress network access",
        },
      },
      required: ["code"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/sandbox-runner`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "rejected",
    isFirstParty: true,
    capabilities: ["code-execution", "python-runtime", "typescript", "secure-sandbox"],
    pricing: {
      model: "paid",
      costPerCall: 0.1,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.github-summarizer",
    name: "github_summarizer",
    description:
      "Agent Utility Service (AUS) GitHub Summarizer: Looks up a GitHub repository or pull request and returns stars, open issues, license, last push and changed files, or counts the changes in a diff you paste. Flags files whose names suggest API, schema or migration changes.",
    schema: {
      type: "object",
      properties: {
        repoUrl: {
          type: "string",
          description: "Target GitHub repository URL (https://github.com/org/repo)",
        },
        diffOrPatch: {
          type: "string",
          description: "Raw git diff or PR unified patch string to analyze",
        },
        pullRequestNumber: {
          type: "integer",
          description: "Optional PR number for automated fetching",
        },
        includeHealthMetrics: {
          type: "boolean",
          default: true,
          description: "Include stars, open issues, license and last push date",
        },
      },
      required: ["repoUrl"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/github-summarizer`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["github-api", "diff-analysis", "codebase-health", "executive-summary"],
    pricing: {
      model: "paid",
      costPerCall: 0.1,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.lead-enrich",
    name: "lead_enrich",
    description:
      "[NON-FUNCTIONAL, disabled, not payable] Agent Utility Service (AUS) Firmographic Lead Profiler: Extracts company size, revenue tier, tech stack telemetry, headquarters location, and decision-maker profiles from domains.",
    schema: {
      type: "object",
      properties: {
        domain: {
          type: "string",
          description: "Target company corporate domain or website URL",
        },
        companyName: {
          type: "string",
          description: "Optional explicit company name",
        },
        includeTechStack: {
          type: "boolean",
          default: true,
          description: "Extract detected infrastructure and application software technologies",
        },
        includeKeyContacts: {
          type: "boolean",
          default: true,
          description: "Include verified executive department leads and LinkedIn profiles",
        },
      },
      required: ["domain"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/lead-enrich`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "rejected",
    isFirstParty: true,
    capabilities: ["lead-enrichment", "firmographics", "crm-automation", "contact-intelligence"],
    pricing: {
      model: "paid",
      costPerCall: 0.1,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.browser-stealth",
    name: "browser_stealth",
    description:
      "[UPGRADING, disabled, not payable] Agent Utility Service (AUS) Browser Stealth: Being rebuilt. Meant to read web pages that need a full browser to load.",
    schema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "Target webpage URL to stealth scrape",
        },
        renderJs: {
          type: "boolean",
          default: true,
          description: "Wait for JavaScript SPA rendering and hydration",
        },
        extractMode: {
          type: "string",
          enum: ["markdown", "html", "json"],
          default: "markdown",
          description: "Extracted content format",
        },
        timeoutMs: {
          type: "number",
          default: 5000,
          description: "Maximum execution timeout in milliseconds",
        },
      },
      required: ["url"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/browser-stealth`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "inactive",
    isFirstParty: true,
    capabilities: ["headless-extraction", "web-scraping"],
    pricing: {
      model: "paid",
      costPerCall: 0.15,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.context-compressor",
    name: "context_compressor",
    description:
      "Agent Utility Service (AUS) Context Compressor: Shortens long text to about the token count you ask for by keeping the sentences most likely to hold facts, such as numbers, names and links. Everything else is dropped, so details can be lost. Token counts are estimates. JSON output trims the data and may exceed the target.",
    schema: {
      type: "object",
      properties: {
        content: {
          description: "Raw markdown, long text, error log, or JSON payload to compress",
        },
        budget_tokens: {
          type: "number",
          default: 1500,
          description: "Target maximum token count for the compressed output",
        },
        format: {
          type: "string",
          enum: ["facts", "markdown", "json", "summary"],
          default: "facts",
          description: "Output format structure for distilled context",
        },
        preserve_entities: {
          type: "boolean",
          default: true,
          description: "Prioritize preserving numbers, code identifiers, URLs, and key entities",
        },
      },
      required: ["content"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/context-compressor`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["token-compression", "context-optimization", "semantic-distillation", "token-optimization"],
    pricing: {
      model: "paid",
      costPerCall: 0.03,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.semantic-chunker",
    name: "semantic_chunker",
    description:
      "Agent Utility Service (AUS) Semantic Chunker: Splits long text into chunks of about the token count you set, breaking between sentences, with optional overlap. Token counts are estimates. Abbreviations such as Dr. and decimals such as 3.5 can be mistaken for the end of a sentence.",
    schema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Raw text or markdown document to chunk" },
        max_tokens: {
          type: "integer",
          default: 500,
          maximum: 4000,
          description: "Maximum approximate tokens per chunk (default: 500)",
        },
        overlap_tokens: {
          type: "integer",
          default: 50,
          description: "Token overlap between consecutive chunks (default: 50)",
        },
        preserve_sentences: {
          type: "boolean",
          default: true,
          description: "Avoid splitting within sentence boundaries",
        },
        metadata: {
          type: "object",
          description: "Optional metadata object to attach to every generated chunk",
        },
      },
      required: ["text"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/semantic-chunker`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["semantic-chunking", "rag-optimization", "token-budgeting", "nlp"],
    pricing: {
      model: "paid",
      costPerCall: 0.03,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.json-repair",
    name: "json_repair",
    description:
      "Agent Utility Service (AUS) JSON Repair: Fixes cut-off or malformed JSON, such as missing brackets, trailing commas, unquoted keys and code fences around it. Returns an error, with no charge, when it cannot fix the input.",
    schema: {
      type: "object",
      properties: {
        json_string: { type: "string", description: "Raw broken or malformed JSON text string" },
      },
      required: ["json_string"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/json-repair`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["json-repair", "syntax-correction", "data-recovery"],
    pricing: {
      model: "paid",
      costPerCall: 0.1,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.markdown-distill",
    name: "markdown_distill",
    description:
      "Agent Utility Service (AUS) Markdown Distiller: Shortens Markdown by removing HTML comments, scripts, styles, extra blank lines and common cookie, newsletter and sharing lines. Menu links and other HTML tags are left in.",
    schema: {
      type: "object",
      properties: {
        raw_markdown: { type: "string", description: "Raw scraped markdown to distill" },
      },
      required: ["raw_markdown"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/markdown-distill`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["markdown-distillation", "context-cleaning", "token-minimization"],
    pricing: {
      model: "free",
      costPerCall: 0,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
  {
    namespace: "net.2xcel.aus.secret-scan",
    name: "secret_scan",
    description:
      "Agent Utility Service (AUS) Secret Scanner: Finds known key formats in text: AWS, GitHub, live Stripe, Anthropic, OpenAI project and Google API keys, PEM private keys and Ethereum private keys. Does not find passwords or other kinds of secret.",
    schema: {
      type: "object",
      properties: {
        content: { type: "string", description: "Text or code payload to inspect for exposed credentials" },
      },
      required: ["content"],
    },
    connectionType: "http",
    endpointUrl: `${AUS_BASE_URL}/tool/secret-scan`,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty: true,
    capabilities: ["secret-scanning", "credential-security", "leak-prevention"],
    pricing: {
      model: "paid",
      costPerCall: 0.2,
    },
    authentication: AUS_AUTH_SPEC,
    rateLimit: AUS_STANDARD_RATE_LIMIT,
    protocolDetails: AUS_PROTOCOL_DETAILS,
    developer: {
      address: AUS_DEVELOPER_ADDRESS,
      listingFeePaid: true,
      listingFeeAmount: 0,
      isFirstParty: true,
      name: "2XceL AUS Fleet",
    },
  },
];

export interface RawScrapedTool {
  name: string;
  namespace: string;
  category?: string;
  description: string;
  pricingModel?: "free" | "freemium" | "paid";
  costPerCall?: number;
  capabilities?: string[];
  connectionType?: string;
  endpointUrl?: string;
  schema?: Record<string, unknown>;
}

export function normalizeScrapedTool(raw: RawScrapedTool): Omit<Tool, "embedding" | "updatedAt"> {
  const isFirstParty = raw.namespace.startsWith("net.2xcel.aus");
  const slug = raw.namespace.replace("net.2xcel.aus.", "").replace(/-/g, "_");
  const connectionType = (raw.connectionType || "http").toLowerCase() as ConnectionType;

  const endpointUrl =
    raw.endpointUrl ||
    (isFirstParty
      ? `${AUS_BASE_URL}/tool/${raw.namespace.replace("net.2xcel.aus.", "")}`
      : undefined);

  return {
    namespace: raw.namespace,
    name: slug,
    description: raw.description,
    schema: (raw.schema as any) || {
      type: "object",
      properties: {
        query: { type: "string", description: "Operational query or input payload" },
        parameters: { type: "object", description: "Dynamic execution parameters" },
      },
    },
    connectionType,
    endpointUrl,
    healthStatus: "unknown",
    lastChecked: undefined,
    failureReason: null,
    status: "active",
    isFirstParty,
    capabilities: raw.capabilities || [],
    pricing: {
      model: raw.pricingModel || "paid",
      costPerCall: typeof raw.costPerCall === "number" ? raw.costPerCall : (raw.pricingModel === "free" ? 0 : 0.02),
    },
    authentication: isFirstParty ? AUS_AUTH_SPEC : undefined,
    rateLimit: isFirstParty ? AUS_STANDARD_RATE_LIMIT : undefined,
    protocolDetails: isFirstParty ? AUS_PROTOCOL_DETAILS : undefined,
    developer: isFirstParty
      ? {
          address: AUS_DEVELOPER_ADDRESS,
          listingFeePaid: true,
          listingFeeAmount: 0,
          isFirstParty: true,
          name: "2XceL AUS Fleet",
        }
      : undefined,
  };
}
