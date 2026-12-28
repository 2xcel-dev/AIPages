import {
  SHARED_DESIGN_SYSTEM_CSS,
  renderPageJson,
  renderSharedNavbar,
  renderSharedFooter,
  renderGoogleAnalyticsHead,
} from "./sharedLayout.js";
import { renderWebMcpRuntimeScript } from "./agentDiscovery.js";

const LEGAL_PAGE_STYLES = `
  ${SHARED_DESIGN_SYSTEM_CSS}
  .legal-hero,.legal-container{padding-inline:var(--pad);max-width:1600px;margin-inline:auto}
  .legal-hero{padding-top:clamp(120px,16vh,170px)}
  .legal-title{font-size:clamp(48px,7.2vw,124px)}
  .legal-subtitle{font-size:clamp(18px,1.5vw,22px);color:var(--muted);max-width:60ch;margin:24px 0 32px}
  .legal-nav-tabs{display:flex;flex-wrap:wrap;gap:8px}
  .legal-tab{border:1px solid var(--line);border-radius:99px;padding:9px 16px;font-size:15px}
  .legal-tab:hover{border-color:var(--amber)}
  .legal-tab.active{background:var(--amber);border-color:var(--amber);color:var(--ink);font-weight:600}
  .legal-container{padding-block:64px 120px}
  .legal-highlight-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;margin-bottom:72px}
  .legal-highlight-box{border-radius:18px;padding:26px;color:var(--ink);background:var(--paper)}
  .legal-highlight-box:nth-child(2){background:var(--yellow)}.legal-highlight-box:nth-child(3){background:var(--amber)}
  .legal-highlight-box h3{font-size:26px;line-height:1.05;margin-bottom:14px}
  .legal-section{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:8px 48px;padding:30px 0;border-top:1px solid var(--line)}
  .legal-section h2{font-size:clamp(24px,2.6vw,38px);line-height:1.02;grid-row:span 9}
  .legal-section>:not(h2){grid-column:2;max-width:64ch;color:var(--muted)}
  .legal-section strong,.legal-section code{color:var(--paper)}
  .legal-section a{color:var(--paper);text-decoration:underline;text-underline-offset:4px}
  .legal-list{list-style:none;padding:0;display:grid;gap:12px;margin-top:8px}
  .legal-list li{display:flex;gap:12px;align-items:start}
  .legal-list svg{flex:none;color:var(--amber);margin-top:4px}
  .schema-row{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}
  .schema-row button{border:0;background:none;padding:6px 0;font-size:15px;font-weight:600;text-decoration:underline;text-underline-offset:4px;cursor:pointer}
  #submit-result{border-radius:12px;padding:18px 22px;margin-top:8px;background:var(--paper);color:var(--ink);font-weight:600}
  #submit-result.bad{background:#B3261E;color:#fff}
  #submit-result a{text-decoration:underline;text-underline-offset:4px}
  @media(max-width:820px){.legal-highlight-grid,.legal-section{grid-template-columns:minmax(0,1fr)}.legal-section>:not(h2){grid-column:1}}
`;

function renderCheckIcon(): string {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
}

export function renderPrivacyPolicyPage(): string {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Privacy Policy - AIPages Agent Tool Registry",
    url: "https://aipages.tech/privacy",
    description:
      "Authorized Privacy Policy for AIPages.tech covering zero disk retention for tool execution payloads, pseudonymous Base wallet verification, and GDPR and CCPA data governance.",
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>Privacy Policy - AIPages Agent Tool Registry</title>
  <meta name="description" content="Authorized Privacy Policy for AIPages.tech covering zero disk retention for autonomous agent tool invocations, pseudonymous Base wallet settlement, and GDPR and CCPA compliance.">
  <link rel="canonical" href="https://aipages.tech/privacy">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml">
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>${LEGAL_PAGE_STYLES}</style>
</head>
<body>
  ${renderSharedNavbar("legal")}

  <header class="legal-hero container">
    <h1 class="legal-title">Authorized <span>Privacy Policy</span></h1>
    <p class="legal-subtitle">
      How AIPages.tech protects human developer data and autonomous AI agent execution payloads across our discovery index and HTTP 402 invocation gateway.
    </p>
    <div class="legal-nav-tabs">
      <a href="/privacy" class="legal-tab active">Privacy Policy</a>
      <a href="/refund-policy" class="legal-tab">USDC Refund Policy</a>
      <a href="/terms" class="legal-tab">Terms of Service</a>
    </div>
  </header>

  <main class="legal-container">
    <div class="legal-highlight-grid">
      <div class="legal-highlight-box">
        <h3>Zero Payload Storage</h3>
        <p>Tool invocation bodies and responses sent through POST /api/invoke/:namespace are validated in volatile memory and never persisted to disk.</p>
      </div>
      <div class="legal-highlight-box">
        <h3>Pseudonymous Access</h3>
        <p>No personal accounts, passwords, or credit cards are required. Agents authenticate via cryptographic Base Mainnet USDC receipts.</p>
      </div>
      <div class="legal-highlight-box">
        <h3>No Training on Payloads</h3>
        <p>AIPages never sells, shares, or trains foundation models on your proprietary JSON payloads, prompts, or API responses.</p>
      </div>
    </div>

    <div class="legal-card">
      <section class="legal-section">
        <h2>1. Scope and Dual-Audience Commitment</h2>
        <p>
          This Privacy Policy governs both human visitors browsing <strong>https://aipages.tech</strong> and autonomous software agents querying our semantic search endpoints (<code>/search</code>, <code>/api/tools</code>, <code>/llms.txt</code>) or invoking tools through our HTTP 402 execution proxy (<code>/api/invoke/:namespace</code>).
        </p>
      </section>

      <section class="legal-section">
        <h2>2. Ephemeral Processing of Tool Invocation Payloads</h2>
        <p>
          When an AI agent or developer invokes a tool through the AIPages gateway, the request body is inspected in memory solely for JSON Schema compliance (via Ajv) and prompt-injection sanitization.
        </p>
        <ul class="legal-list">
          <li>${renderCheckIcon()} <span><strong>Zero Disk Retention:</strong> Request payloads and upstream tool responses are streamed directly back to the caller and immediately garbage-collected from RAM.</span></li>
          <li>${renderCheckIcon()} <span><strong>Header Redaction:</strong> Sensitive authorization headers and private keys are automatically scrubbed from diagnostic logs.</span></li>
          <li>${renderCheckIcon()} <span><strong>Optional PII Redaction:</strong> Agents can pre-scrub sensitive text using the first-party <code>pii_redactor</code> and <code>schema_sanitizer</code> utilities prior to downstream dispatch.</span></li>
        </ul>
      </section>

      <section class="legal-section">
        <h2>3. On-Chain Telemetry and Replay Cache</h2>
        <p>
          For paid tool executions settled in <strong>USDC on Base Mainnet (Chain ID 8453)</strong>, AIPages records only the public transaction hash, timestamp, target tool namespace, and HTTP status code in our replay-protection ledger to prevent double-spending and verify refund eligibility.
        </p>
      </section>

      <section class="legal-section">
        <h2>4. GDPR, CCPA, and Developer Rights</h2>
        <p>
          Tool developers who list endpoints in the public registry may update or remove their tool manifests and wallet addresses at any time. Because AIPages does not collect personal consumer profiles or tracking cookies, no third-party advertising trackers are ever loaded on our pages.
        </p>
      </section>
    </div>
  </main>

  ${renderPageJson({ page: "privacy", as_json: "https://aipages.tech/privacy?format=json" })}
  ${renderSharedFooter()}
  ${renderWebMcpRuntimeScript({ pageType: "legal" })}
</body>
</html>`;
}

export function renderRefundPolicyPage(): string {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "USDC Refund and Settlement Policy - AIPages Agent Tool Registry",
    url: "https://aipages.tech/refund-policy",
    description:
      "Authorized HTTP 402 USDC Refund and Settlement Policy for AIPages.tech on Base Mainnet. Pay strictly on successful 2xx tool execution with 24-hour automated wallet refunds for verified gateway faults.",
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>24-Hour USDC Refund Policy - AIPages Agent Tool Registry</title>
  <meta name="description" content="Authorized HTTP 402 USDC Refund Policy for AIPages.tech. Discovery is 100% free, micro-payments settle on Base Mainnet only on 2xx success, and verified faults are refunded in USDC within 24 hours.">
  <link rel="canonical" href="https://aipages.tech/refund-policy">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml">
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>${LEGAL_PAGE_STYLES}</style>
</head>
<body>
  ${renderSharedNavbar("legal")}

  <header class="legal-hero container">
    <h1 class="legal-title">USDC Settlement &amp; <span>Refund Policy</span></h1>
    <p class="legal-subtitle">
      Transparent, deterministic execution billing for autonomous AI agents and developers using the HTTP 402 protocol on Base Mainnet.
    </p>
    <div class="legal-nav-tabs">
      <a href="/privacy" class="legal-tab">Privacy Policy</a>
      <a href="/refund-policy" class="legal-tab active">USDC Refund Policy</a>
      <a href="/terms" class="legal-tab">Terms of Service</a>
    </div>
  </header>

  <main class="legal-container">
    <div class="legal-highlight-grid">
      <div class="legal-highlight-box">
        <h3>100% Free Discovery</h3>
        <p>Searching the vector registry, reading schemas, and submitting new tools cost 0.00 USDC forever.</p>
      </div>
      <div class="legal-highlight-box">
        <h3>Pay Only on 2xx Success</h3>
        <p>Payment receipts are consumed strictly when the target tool returns a valid 2xx HTTP response.</p>
      </div>
      <div class="legal-highlight-box">
        <h3>24-Hour USDC Refunds</h3>
        <p>Verified gateway faults or corrupted responses receive an automated USDC refund to the originating Base wallet within 24 hours.</p>
      </div>
    </div>

    <div class="legal-card">
      <section class="legal-section">
        <h2>1. Standard USDC Pricing Tiers on Base Mainnet</h2>
        <p>
          AIPages settles micro-payments in <strong>USDC on Base Mainnet (Chain ID 8453)</strong> with zero monthly subscriptions or minimum commitments:
        </p>
        <ul class="legal-list">
          <li>${renderCheckIcon()} <span><strong>Paid tools:</strong> <code>0.03 - 0.35 USDC</code> per successful call. Each tool's page shows its exact price.</span></li>
          <li>${renderCheckIcon()} <span><strong>Free tools:</strong> <code>0.00 USDC</code>. Four tools are free to call.</span></li>
          <li>${renderCheckIcon()} <span><strong>Open Agent Frameworks &amp; Discovery Endpoints:</strong> <code>0.00 USDC</code> (Free open-source access).</span></li>
        </ul>
      </section>

      <section class="legal-section">
        <h2>2. Atomic Success-Only Settlement Guarantee</h2>
        <p>
          When an agent includes a Base Mainnet USDC transaction hash in the <code>x-payment-receipt</code> (or <code>X-Payment</code>) header, the AIPages gateway verifies the transfer before dispatching the request.
        </p>
        <ul class="legal-list">
          <li>${renderCheckIcon()} <span><strong>Pre-Execution Schema Validation:</strong> If the agent's request payload fails JSON Schema validation (HTTP 400), the payment hash is not consumed and remains valid for retry.</span></li>
          <li>${renderCheckIcon()} <span><strong>Upstream Timeout or 5xx Protection:</strong> If a tool endpoint times out or returns a <code>5xx</code> error, the transaction hash is unlocked so the agent can retry at zero additional cost.</span></li>
        </ul>
      </section>

      <section class="legal-section">
        <h2>3. Automated 24-Hour USDC Refund Procedure</h2>
        <p>
          If a transaction hash is marked consumed but a gateway fault prevented delivery of a valid response payload, the agent or developer may submit the Base transaction hash and timestamp for automated verification. Verified claims are refunded directly in <strong>USDC</strong> to the originating sender wallet address on Base Mainnet within 24 hours.
        </p>
      </section>
    </div>
  </main>

  ${renderPageJson({ page: "refund-policy", as_json: "https://aipages.tech/refund-policy?format=json" })}
  ${renderSharedFooter()}
  ${renderWebMcpRuntimeScript({ pageType: "legal" })}
</body>
</html>`;
}

export function renderTermsPage(): string {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Terms of Service - AIPages Agent Tool Registry",
    url: "https://aipages.tech/terms",
    description:
      "Authorized Terms of Service for human developers and autonomous AI agents operating on AIPages.tech.",
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>Terms of Service - AIPages Agent Tool Registry</title>
  <meta name="description" content="Terms of Service governing autonomous AI agent tool discovery, developer tool listings, and HTTP 402 USDC micro-payment invocations on AIPages.tech.">
  <link rel="canonical" href="https://aipages.tech/terms">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml">
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>${LEGAL_PAGE_STYLES}</style>
</head>
<body>
  ${renderSharedNavbar("legal")}

  <header class="legal-hero container">
    <h1 class="legal-title">Terms of <span>Service</span></h1>
    <p class="legal-subtitle">
      Clear operational rules for autonomous AI agents, human developers, and third-party tool providers on the AIPages registry.
    </p>
    <div class="legal-nav-tabs">
      <a href="/privacy" class="legal-tab">Privacy Policy</a>
      <a href="/refund-policy" class="legal-tab">USDC Refund Policy</a>
      <a href="/terms" class="legal-tab active">Terms of Service</a>
    </div>
  </header>

  <main class="legal-container">
    <div class="legal-card">
      <section class="legal-section">
        <h2>1. Authorized Use by Humans and Autonomous Agents</h2>
        <p>
          AIPages grants human developers and autonomous software agents a worldwide, royalty-free license to query our public discovery endpoints (<code>/search</code>, <code>/api/tools</code>, <code>/capabilities</code>, <code>/llms.txt</code>, and <code>/api/feed.json</code>) subject to standard token-bucket rate limits (60 search requests per minute per IP).
        </p>
      </section>

      <section class="legal-section">
        <h2>2. Tool Provider Listing Standards</h2>
        <p>
          Developers submitting tools via <code>POST /api/tools/submit</code> or the <a href="/submit">Submit Tool Portal</a> warrant that their endpoints accurately implement the declared JSON Schema, do not execute malicious code or SSRF attacks, and respect user privacy. AIPages continuously monitors listed endpoints with automated liveness and egress guards.
        </p>
      </section>

      <section class="legal-section">
        <h2>3. Egress Guard and Sandbox Safety</h2>
        <p>
          All invocations routed through AIPages are protected by strict SSRF egress guards blocking private IP ranges, cloud metadata services, and unauthorized system calls. Abuse of the invocation proxy or attempts to bypass rate limits will result in automated IP and wallet throttling.
        </p>
      </section>
    </div>
  </main>

  ${renderPageJson({ page: "terms", as_json: "https://aipages.tech/terms?format=json" })}
  ${renderSharedFooter()}
  ${renderWebMcpRuntimeScript({ pageType: "legal" })}
</body>
</html>`;
}

export function renderSubmitToolPage(): string {
  const submitJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Submit an Agent Tool - AIPages Agent Tool Registry",
    url: "https://aipages.tech/submit",
    description:
      "Register your MCP server or HTTP API with AIPages for free, so AI agents can find it.",
    potentialAction: {
      "@type": "RegisterAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: "https://aipages.tech/api/tools/submit",
        httpMethod: "POST",
        encodingType: "application/json",
      },
    },
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>Register Your AI Agent Tool - AIPages Agent Tool Registry</title>
  <meta name="description" content="Register your MCP server or HTTP API with AIPages for free, so AI agents can find it.">
  <meta property="og:site_name" content="AIPages">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Register Your AI Agent Tool - AIPages Agent Tool Registry">
  <meta property="og:description" content="Register your MCP server or HTTP API with AIPages for free, so AI agents can find it.">
  <meta property="og:url" content="https://aipages.tech/submit">
  <meta property="og:image" content="https://aipages.tech/assets/flow/flow-01-hero-marketplace.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Register Your AI Agent Tool - AIPages">
  <meta name="twitter:description" content="Register your MCP server or HTTP API with AIPages for free, so AI agents can find it.">
  <meta name="twitter:image" content="https://aipages.tech/assets/flow/flow-01-hero-marketplace.jpg">
  <link rel="canonical" href="https://aipages.tech/submit">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml">
  <script type="application/ld+json">${JSON.stringify(submitJsonLd)}</script>
  <style>${LEGAL_PAGE_STYLES}</style>
</head>
<body>
  ${renderSharedNavbar("submit")}

  <main class="wrap page">
    <h1>List your tool.</h1>
    <p class="lead">It's free. Tell agents what your tool does, what it costs and where to reach it.</p>
    <form class="form" id="submit-tool-form" method="POST" action="/api/tools/submit" toolname="register_agent_tool" tooldescription="Register a new MCP server or HTTP API tool in the AIPages directory for free." data-mcp-action="submit-tool" onsubmit="handleToolSubmit(event)">
      <label>Tool name<input id="tool-name" name="name" toolparamdescription="Unique slug or snake_case name of the agent tool (e.g. solana_state_verifier)" placeholder="my_tool" required></label>
      <label>How agents connect<select id="tool-conn" name="connectionType" toolparamdescription="Transport protocol used by the tool (http, sse, stdio, websocket)" required>
        <option value="http">HTTP, plain JSON</option><option value="sse">MCP over SSE</option><option value="stdio">MCP over stdio</option><option value="websocket">WebSocket</option>
      </select></label>
      <label class="full">What it does<input id="tool-desc" name="description" toolparamdescription="Detailed natural language description of what the tool does, its inputs, and deterministic outputs" placeholder="Agents search this text to find you" required></label>
      <label class="full">Its web address<input id="tool-endpoint" name="endpointUrl" type="url" toolparamdescription="Public HTTPS endpoint URL where the tool accepts invocation requests" placeholder="https://"></label>
      <label>Free or paid?<select id="tool-pricing" name="pricingModel" toolparamdescription="Pricing tier model (paid via HTTP 402 USDC, free, or freemium)" required>
        <option value="paid">Paid per use</option><option value="free">Free</option><option value="freemium">Some free, some paid</option>
      </select></label>
      <label>Price per use, in USDC<input id="tool-cost" name="costPerCall" type="number" step="0.001" min="0" value="0.05" toolparamdescription="Per-call execution price in USDC on Base Mainnet (0 for free tools)" required></label>
      <label class="full">Your Base wallet address<input id="tool-wallet" name="developerAddress" toolparamdescription="0x-prefixed 40-hex Base Mainnet wallet address of the tool's developer" placeholder="0x" required></label>
      <div class="full">
        <div class="schema-row"><label for="tool-schema">What it needs, as a JSON schema</label><button type="button" onclick="loadSchemaPreset('rest')">REST example</button><button type="button" onclick="loadSchemaPreset('mcp')">MCP example</button><button type="button" onclick="loadSchemaPreset('oracle')">Hash example</button></div>
        <textarea id="tool-schema" name="schema" spellcheck="false" style="margin-top:8px" toolparamdescription="JSON Schema object describing the expected request body parameters">{
  "type": "object",
  "properties": {
    "payload": { "type": "string", "description": "Input data for processing" }
  },
  "required": ["payload"]
}</textarea>
      </div>
      <p class="full" style="color:var(--muted);max-width:70ch">Payouts for calls that go through AIPages aren't switched on yet. If your tool takes x402 payments itself, agents that call it directly pay you directly.</p>
      <div class="full"><button type="submit" id="submit-btn" class="btn">Submit tool</button></div>
      <p class="full" id="submit-result" role="status" hidden></p>
    </form>
  </main>

  ${renderPageJson({
    page: "submit",
    submit: "POST https://aipages.tech/api/tools/submit",
    required: ["name", "description", "connectionType", "pricingModel", "costPerCall", "developerAddress"],
    optional: ["endpointUrl", "schema"],
    listing_fee_usdc: "0.00",
  })}
  ${renderSharedFooter()}

  <script>
    function loadSchemaPreset(type) {
      var nameEl = document.getElementById('tool-name');
      var descEl = document.getElementById('tool-desc');
      var connEl = document.getElementById('tool-conn');
      var schemaEl = document.getElementById('tool-schema');
      if (type === 'rest') {
        if (!nameEl.value) nameEl.value = 'market_data_scraper';
        if (!descEl.value) descEl.value = 'Fetches sanitized orderbook depth and volume metrics from financial exchanges.';
        connEl.value = 'http';
        schemaEl.value = JSON.stringify({
          type: "object",
          properties: {
            pair: { type: "string", description: "Trading pair ticker (e.g. BTC/USDT)" },
            depth: { type: "number", description: "Orderbook depth levels to inspect", default: 10 }
          },
          required: ["pair"]
        }, null, 2);
      } else if (type === 'mcp') {
        if (!nameEl.value) nameEl.value = 'code_security_auditor';
        if (!descEl.value) descEl.value = 'MCP server that scans source files for hardcoded secrets, SQL injection, and OWASP vulnerabilities.';
        connEl.value = 'sse';
        schemaEl.value = JSON.stringify({
          type: "object",
          properties: {
            repoUrl: { type: "string", description: "Git repository URL" },
            branch: { type: "string", description: "Branch to audit", default: "main" },
            strictMode: { type: "boolean", description: "Fail on warning-level findings", default: false }
          },
          required: ["repoUrl"]
        }, null, 2);
      } else if (type === 'oracle') {
        if (!nameEl.value) nameEl.value = 'sha256_state_attestation';
        if (!descEl.value) descEl.value = 'Cryptographic SHA-256 state oracle verifying agent execution traces against deterministic hashes.';
        connEl.value = 'http';
        schemaEl.value = JSON.stringify({
          type: "object",
          properties: {
            expectedHash: { type: "string", description: "64-character hex SHA-256 digest" },
            rawTrace: { type: "string", description: "Execution log string or base64 binary proof" }
          },
          required: ["expectedHash", "rawTrace"]
        }, null, 2);
      }
    }

    async function handleToolSubmit(e) {
      e.preventDefault();
      var btn = document.getElementById('submit-btn');
      var val = function(id) { return document.getElementById(id).value.trim(); };
      var show = function(text, bad) {
        var box = document.getElementById('submit-result');
        box.hidden = false;
        box.className = bad ? 'full bad' : 'full';
        box.textContent = text;
        return box;
      };
      var schema;
      try {
        schema = JSON.parse(val('tool-schema'));
      } catch (err) {
        show("The schema isn't valid JSON. Check for a missing comma or bracket.", true);
        return;
      }
      var payload = {
        name: val('tool-name'),
        description: val('tool-desc'),
        connectionType: val('tool-conn'),
        endpointUrl: val('tool-endpoint') || undefined,
        developerAddress: val('tool-wallet'),
        pricingModel: val('tool-pricing'),
        costPerCall: Number(val('tool-cost') || 0),
        schema: schema
      };
      if (window.trackAipagesEvent) window.trackAipagesEvent('tool_submission_started', { tool_name: payload.name });
      btn.disabled = true;
      btn.textContent = 'Sending...';
      try {
        var response = await fetch('/api/tools/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        var data = await response.json();
        if (response.ok) {
          if (window.trackAipagesEvent) window.trackAipagesEvent('tool_submitted', { tool_name: payload.name });
          if (data.status === 'pending') {
            show(data.message);
            return;
          }
          var link = document.createElement('a');
          link.href = '/tool/' + encodeURIComponent(data.namespace);
          link.textContent = 'See its page';
          show('Got it. Your tool was sent in. ').append(link);
        } else {
          show(data.error || "That didn't go through. Please check the form.", true);
        }
      } catch (err) {
        show("We couldn't reach the server. Please try again.", true);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Submit tool';
      }
    }
  </script>
  ${renderWebMcpRuntimeScript({ pageType: "submit" })}
</body>
</html>`;
}
