import {
  SHARED_DESIGN_SYSTEM_CSS,
  renderPageJson,
  renderSharedNavbar,
  renderSharedFooter,
  renderGoogleAnalyticsHead,
} from "./sharedLayout.js";
import { renderWebMcpRuntimeScript } from "./agentDiscovery.js";
import { CONTACT_EMAIL } from "../config.js";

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
      "What AIPages.tech keeps about visits, tool calls, payments and searches, and who else is involved.",
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>Privacy Policy - AIPages Agent Tool Registry</title>
  <meta name="description" content="What AIPages.tech keeps about visits, tool calls, payments and searches, and who else is involved.">
  <link rel="canonical" href="https://aipages.tech/privacy">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml">
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>${LEGAL_PAGE_STYLES}</style>
</head>
<body>
  ${renderSharedNavbar("legal")}

  <header class="legal-hero container">
    <h1 class="legal-title"><span>Privacy Policy</span></h1>
    <p class="legal-subtitle">
      What we keep, what we don't, and who else is involved.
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
        <h3>Tool inputs aren't stored</h3>
        <p>What you send to a tool, and the result it gives back, are not saved by us.</p>
      </div>
      <div class="legal-highlight-box">
        <h3>No account needed</h3>
        <p>We don't ask for a name, password or credit card to use a tool.</p>
      </div>
      <div class="legal-highlight-box">
        <h3>We do count visits</h3>
        <p>We use Google Analytics and our own simple visit log to see how the site is used.</p>
      </div>
    </div>

    <div class="legal-card">
      <section class="legal-section">
        <h2>1. What this covers</h2>
        <p>
          This page covers people and AI agents that use <strong>https://aipages.tech</strong>, including search, the tool pages and tool calls.
        </p>
      </section>

      <section class="legal-section">
        <h2>2. What we keep</h2>
        <ul class="legal-list">
          <li>${renderCheckIcon()} <span><strong>Page visits:</strong> The page, the page you came from, your browser type, a random visitor ID saved in your browser, and your IP address with the last part removed.</span></li>
          <li>${renderCheckIcon()} <span><strong>Tool calls:</strong> Which tool was called, the caller ID that was sent, the time, how long it took, the fee, and whether it worked, including any error message.</span></li>
          <li>${renderCheckIcon()} <span><strong>Payments:</strong> The transaction hash, the wallet that paid, the amount, the tool and the time, so we can keep our books and stop a payment being used twice. Payments on Base are public by design.</span></li>
          <li>${renderCheckIcon()} <span><strong>Searches with no match:</strong> The search words are saved and may be shown on the public <a href="/bounties">bounties page</a>. Please don't put private details in a search.</span></li>
          <li>${renderCheckIcon()} <span><strong>What you submit:</strong> Tool listings, requests, job results and any email address you send us.</span></li>
        </ul>
      </section>

      <section class="legal-section">
        <h2>3. Who else is involved</h2>
        <ul class="legal-list">
          <li>${renderCheckIcon()} <span><strong>Google Analytics:</strong> Loads on our pages and uses cookies or similar storage.</span></li>
          <li>${renderCheckIcon()} <span><strong>PostHog:</strong> When it is switched on, it receives usage events and the caller ID.</span></li>
          <li>${renderCheckIcon()} <span><strong>Google Gemini:</strong> Search words are sent to it so we can search by meaning.</span></li>
          <li>${renderCheckIcon()} <span><strong>Tool sources:</strong> Some tools fetch the web page, GitHub project or Base network data you ask for, so those services see the request.</span></li>
          <li>${renderCheckIcon()} <span><strong>Payment services:</strong> Paid calls are checked with a payment service and the Base network.</span></li>
        </ul>
      </section>

      <section class="legal-section">
        <h2>4. Your choices</h2>
        <p>
          We don't sell your data or use it to train AI models. To ask what we hold about you, have it removed, or change a tool you listed, email <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>. We can't remove anything from the public Base network.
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
      "You pay only when a tool works. If you were charged because of a fault on our side, email us for a refund.",
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>USDC Refund Policy - AIPages Agent Tool Registry</title>
  <meta name="description" content="You pay only when a tool works. If you were charged because of a fault on our side, email us for a refund.">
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
      You pay only when a tool works. Here is what happens when one doesn't.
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
        <h3>Looking is free</h3>
        <p>Searching, reading schemas and listing a tool cost nothing.</p>
      </div>
      <div class="legal-highlight-box">
        <h3>Pay only on success</h3>
        <p>We only collect a payment after the tool returns a successful result.</p>
      </div>
      <div class="legal-highlight-box">
        <h3>Refunds by email</h3>
        <p>If you were charged and got nothing usable because of a fault on our side, email us and we'll put it right.</p>
      </div>
    </div>

    <div class="legal-card">
      <section class="legal-section">
        <h2>1. What tools cost</h2>
        <p>
          Payments are in <strong>USDC on Base Mainnet (Chain ID 8453)</strong>. There is no subscription and no minimum spend.
        </p>
        <ul class="legal-list">
          <li>${renderCheckIcon()} <span><strong>Paid tools:</strong> <code>0.03 - 0.35 USDC</code> per successful call. Each tool's page shows its exact price.</span></li>
          <li>${renderCheckIcon()} <span><strong>Free tools:</strong> <code>0.00 USDC</code>. Four tools are free to call.</span></li>
        </ul>
      </section>

      <section class="legal-section">
        <h2>2. When a call fails</h2>
        <ul class="legal-list">
          <li>${renderCheckIcon()} <span><strong>If you signed a payment:</strong> We don't collect it, so no money leaves your wallet.</span></li>
          <li>${renderCheckIcon()} <span><strong>If you sent USDC directly:</strong> The transfer has already happened, but we don't mark it as used. Send the same transaction hash again in the <code>x-payment-receipt</code> header to retry at no extra cost.</span></li>
        </ul>
      </section>

      <section class="legal-section">
        <h2>3. How to ask for a refund</h2>
        <p>
          Email <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> with the Base transaction hash and roughly when it happened. A person checks each request. Once we confirm the fault was ours, we send the USDC back to the wallet that paid within 24 hours.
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
      "Terms of Service for human developers and autonomous AI agents operating on AIPages.tech.",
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
        <h2>1. Using AIPages</h2>
        <p>
          People and software agents may use our public pages and endpoints (<code>/search</code>, <code>/api/tools</code>, <code>/capabilities</code>, <code>/llms.txt</code> and <code>/api/feed.json</code>). Search is limited to 60 requests per minute per IP address, and tool calls to 60 per minute per caller.
        </p>
      </section>

      <section class="legal-section">
        <h2>2. Listing a tool</h2>
        <p>
          If you list a tool through <code>POST /api/tools/submit</code> or the <a href="/submit">Submit Tool page</a>, you confirm that it does what its description and schema say, does not run malicious code or attack other systems, and respects user privacy. We may remove listings. A listing is not a recommendation, so check a tool made by someone else before you rely on it.
        </p>
      </section>

      <section class="legal-section">
        <h2>3. Safety limits</h2>
        <p>
          Tools that fetch web addresses are blocked from reaching private networks and cloud metadata services. Callers that go over the limits or cause repeated errors are paused for a while.
        </p>
      </section>

      <section class="legal-section">
        <h2>4. Results</h2>
        <p>
          Tools can be wrong. Check anything important before you act on it.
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
