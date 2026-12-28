/**
 * Playground: four free jobs anyone can run in plain language, plus the raw console
 * for developers, which can also pay for a call from a browser wallet.
 */
import type { Tool } from "../types.js";
import {
  SHARED_DESIGN_SYSTEM_CSS,
  renderPageJson,
  renderRoloCards,
  renderSharedNavbar,
  renderSharedFooter,
  renderGoogleAnalyticsHead,
} from "./sharedLayout.js";
import { generateSamplePayload } from "./toolPage.js";
import { priceLabel, sortForShow, toolStanding, toolTitle } from "./toolCopy.js";
import { escapeHtml } from "./utils.js";

const FREE_JOBS = [
  { slug: "parse-markdown", job: "Read a web page", about: "Gives you just the words from a page, without the page layout around them.", label: "Paste a web address", kind: "url", sample: "https://example.com" },
  { slug: "markdown-distill", job: "Tidy copied text", about: "Takes out clutter, like cookie notices, from text you copied off a website.", label: "Paste your text", kind: "text", sample: "# Banana bread\n\nMash 3 bananas. Bake for 50 minutes.\n\nAccept all cookies" },
  { slug: "schema-sanitizer", job: "Strip out web code", about: "Removes web page code that got mixed in with your text.", label: "Paste your text", kind: "text", sample: "Hi <b>Ada</b>, see you at <i>3</i>." },
  { slug: "gas-optimizer", job: "Check a network fee", about: "Shows what it costs right now to send a payment on Base, the network we use.", label: "How fast should it go?", kind: "pick", sample: "standard" },
];

export function renderPlaygroundPage(allTools: Tool[], selectedNamespace?: string): string {
  const tools = allTools.filter((t) => toolStanding(t) !== "not-ready");
  const selectedTool =
    tools.find((t) => t.namespace === selectedNamespace) ||
    tools.find((t) => t.namespace === "net.2xcel.aus.schema-sanitizer") ||
    tools[0];

  const ours = sortForShow(tools.filter((t) => toolStanding(t) === "ours"));
  const others = tools.filter((t) => toolStanding(t) === "other");
  const options = (list: Tool[]) =>
    list
      .map(
        (t) =>
          `<option value="${escapeHtml(t.namespace)}"${t.namespace === selectedTool?.namespace ? " selected" : ""}>${escapeHtml(toolTitle(t))}, ${priceLabel(t)}</option>`,
      )
      .join("");

  // Build tool dictionary for dynamic client-side sample payload swapping
  const toolPayloadMap: Record<string, { payload: string; endpoint: string; isX402: boolean; costUsdc: number; name: string; description: string }> = {};
  for (const t of tools) {
    const sample = generateSamplePayload(t.schema);
    toolPayloadMap[t.namespace] = {
      payload: JSON.stringify(sample, null, 2),
      endpoint: `/tool/${t.namespace}`,
      isX402: t.pricing?.model === "paid" || t.pricing?.model === "freemium",
      costUsdc: Number(t.pricing?.costPerCall ?? 0),
      name: t.name,
      description: t.description,
    };
  }

  const initialPayload = selectedTool ? (toolPayloadMap[selectedTool.namespace]?.payload || "{}") : "{}";
  const initialIsX402 = selectedTool ? Boolean(toolPayloadMap[selectedTool.namespace]?.isX402) : false;
  const initialCostUsdc = selectedTool ? (toolPayloadMap[selectedTool.namespace]?.costUsdc ?? 0) : 0;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>Playground: try AI agent tools free | AIPages</title>
  <meta name="description" content="Run four AI agent tools free in your browser. No account, no code and no payment.">
  <link rel="canonical" href="https://aipages.tech/playground">
  <style>
    ${SHARED_DESIGN_SYSTEM_CSS}
    .dev{margin-top:80px;border-top:1px solid var(--line);padding-top:40px}
    .dev summary{cursor:pointer;font-size:clamp(24px,2.6vw,38px);font-weight:800;letter-spacing:-.04em;line-height:1.1}
    .dev summary::marker{color:var(--amber)}
    .pg-row{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;justify-content:space-between;margin-bottom:14px}
    .pane .pg-link{border:0;background:none;padding:8px 0;font-weight:600;font-size:15px;text-decoration:underline;text-underline-offset:4px;cursor:pointer}
    .pg-links{display:flex;gap:18px}
    .pg-receipt{width:100%;border:2px solid #000;border-radius:12px;background:#fff;padding:13px 16px;font-family:var(--mono);font-size:15px;margin-top:8px}
    .pg-status-pill{border-radius:8px;padding:5px 11px;font-weight:700;font-size:15px;background:var(--line)}
    .pg-status-200{background:#7EE2A8;color:#06200F}.pg-status-402{background:var(--yellow);color:var(--ink)}.pg-status-err{background:#B3261E;color:#fff}
    #pg-response{font:500 15px/1.65 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere;max-height:460px;overflow:auto}
    .result.bad{border:3px solid var(--rust)}
  </style>
</head>
<body>
  ${renderSharedNavbar("playground")}

  <main class="wrap page">
    <h1>Try one now.</h1>
    <p class="lead">Each tool here does one small job. Pick one and see what it does. It's free, and you don't need an account or any code.</p>
    <form id="p-form">
      <h2 class="stepname" id="s1"><span>1</span>Pick a job</h2>
      <div class="rolo" id="p-jobs" role="group" aria-labelledby="s1">${renderRoloCards(FREE_JOBS.map((j) => ({ title: j.job, body: `<p>${j.about}</p>` })))}</div>
      <h2 class="stepname"><span>2</span>Fill in the box</h2>
      <label class="field"><span id="p-label">${FREE_JOBS[0].label}</span><span id="p-field"><input id="p-val" type="url" required value="${FREE_JOBS[0].sample}"></span></label>
      <p style="margin-top:12px;color:var(--muted)">We've put in an example, so you can go straight to step 3.</p>
      <h2 class="stepname"><span>3</span>Press the button</h2>
      <button class="btn" id="p-run">Run it</button>
    </form>
    <div class="result" id="p-result" style="margin-top:28px" aria-live="polite"><p id="p-out">Your result will show up here.</p></div>
    <details class="codeview"><summary>See what an agent sends and gets back</summary>
      <div class="split"><div class="pane"><h2 class="sr-only">Request and answer</h2><h3>Sent</h3><pre id="p-in"></pre></div><div class="pane"><h3>Received</h3><pre id="p-raw">Nothing yet.</pre></div></div>
    </details>
    <p style="margin-top:56px"><a class="textlink" href="/how-it-works">New to all this? Read how it works</a></p>

    <details class="dev"${selectedNamespace && selectedTool?.namespace === selectedNamespace ? " open" : ""} id="console"><summary>For developers: call any tool</summary>
      <p class="lead">Edit the JSON and send a real request. Free tools run straight away. Paid tools answer with their price until you attach a payment.</p>
      <div class="picker">
        <label for="pg-tool-select">Select Tool:</label>
        <select id="pg-tool-select" onchange="handleToolChange(this.value)">
          <optgroup label="Run by AIPages">${options(ours)}</optgroup>${others.length ? `<optgroup label="Listed by others">${options(others)}</optgroup>` : ""}
        </select>
        <code id="pg-endpoint-badge">POST /tool/${escapeHtml(selectedTool?.namespace || "")}</code>
      </div>
      <div class="split">
        <section class="pane lite" aria-label="Request">
          <div class="pg-row"><h3 style="margin:0">Request</h3><div class="pg-links"><button type="button" class="pg-link" onclick="formatPayload()">Format</button><button type="button" class="pg-link" onclick="resetPayload()">Reset</button><button type="button" class="pg-link" onclick="copyCurlSnippet(this)">Copy cURL</button></div></div>
          <textarea id="pg-payload" spellcheck="false" aria-label="Request JSON">${escapeHtml(initialPayload)}</textarea>
          <div id="pg-auth-box" style="${initialIsX402 ? "display: block;" : "display: none;"}">
            <label for="pg-receipt-input"><b>Already paid?</b> Paste the Base USDC transaction hash</label>
            <input type="text" id="pg-receipt-input" class="pg-receipt" placeholder="0x..." />
          </div>
          <div class="acts" style="margin-top:20px">
            <button type="button" id="btn-execute" class="btn" onclick="executeTool()"><span id="btn-execute-text">Send request</span></button>
            <button type="button" id="btn-wallet-pay" class="btn alt" onclick="connectWalletAndRunLive()" style="${initialIsX402 && initialCostUsdc > 0 ? "" : "display: none;"}"><span id="btn-wallet-pay-text">Pay from wallet and run ($${initialCostUsdc.toFixed(2)} USDC)</span></button>
          </div>
        </section>
        <section class="pane" aria-label="Response">
          <div class="pg-row"><h3 style="margin:0">Response</h3><span id="pg-status" class="pg-status-pill pg-status-idle">Not sent yet</span><span id="pg-latency"></span><button type="button" id="btn-copy-response" class="pg-link" onclick="copyResponse()">Copy</button></div>
          <div id="pg-response" tabindex="0" aria-live="polite">The answer will show up here.</div>
        </section>
      </div>
      <p style="margin-top:20px;color:var(--muted);max-width:70ch">Paying from a browser wallet sends real USDC on Base before the tool runs. If the tool then fails, the same transaction hash still works for another try.</p>
    </details>
  </main>

  ${renderPageJson({
    page: "playground",
    free_tools: ours
      .filter((t) => priceLabel(t) === "Free")
      .map((t) => ({ name: t.name, method: "POST", endpoint: `https://aipages.tech/tool/${t.namespace}`, input_schema: t.schema })),
  })}
  ${renderSharedFooter()}

  <script>
    var TOOL_MAP = ${JSON.stringify(toolPayloadMap).replace(/</g, "\\u003c")};
    var currentMode = '${initialIsX402 ? "prod" : "sandbox"}';

    function handleToolChange(namespace) {
      var info = TOOL_MAP[namespace];
      if (!info) return;
      currentMode = info.isX402 ? 'prod' : 'sandbox';

      var textarea = document.getElementById('pg-payload');
      if (textarea) textarea.value = info.payload;

      var endpointBadge = document.getElementById('pg-endpoint-badge');
      if (endpointBadge) endpointBadge.textContent = 'POST ' + info.endpoint;

      var authBox = document.getElementById('pg-auth-box');
      if (authBox) {
        authBox.style.display = info.isX402 ? 'block' : 'none';
      }

      var walletBtn = document.getElementById('btn-wallet-pay');
      var walletBtnText = document.getElementById('btn-wallet-pay-text');
      if (walletBtn) {
        var isPaid = Boolean(info.isX402 && info.costUsdc > 0);
        walletBtn.style.display = isPaid ? 'inline-flex' : 'none';
        if (walletBtnText && isPaid) {
          walletBtnText.textContent = 'Pay from wallet and run ($' + Number(info.costUsdc).toFixed(2) + ' USDC)';
        }
      }
    }

    function selectToolByNamespace(namespace) {
      var select = document.getElementById('pg-tool-select');
      if (select) {
        select.value = namespace;
        handleToolChange(namespace);
      }
    }

    function resetPayload() {
      var select = document.getElementById('pg-tool-select');
      if (select) handleToolChange(select.value);
    }

    function formatPayload() {
      var textarea = document.getElementById('pg-payload');
      if (!textarea) return;
      try {
        var parsed = JSON.parse(textarea.value);
        textarea.value = JSON.stringify(parsed, null, 2);
      } catch (err) {
        alert('Invalid JSON: ' + (err.message || 'Syntax error'));
      }
    }

    async function executeTool() {
      var select = document.getElementById('pg-tool-select');
      var namespace = select ? select.value : '';
      if (!namespace) return;

      var textarea = document.getElementById('pg-payload');
      var receiptInput = document.getElementById('pg-receipt-input');
      var btn = document.getElementById('btn-execute');
      var btnText = document.getElementById('btn-execute-text');
      var statusPill = document.getElementById('pg-status');
      var latencyEl = document.getElementById('pg-latency');
      var responseBox = document.getElementById('pg-response');

      var rawPayload = textarea ? textarea.value.trim() : '{}';
      var parsedData;
      try {
        parsedData = rawPayload ? JSON.parse(rawPayload) : {};
      } catch (err) {
        if (responseBox) responseBox.textContent = '// JSON Parse Error in Request Payload:\\n' + err.message;
        return;
      }

      var headers = {
        'Content-Type': 'application/json'
      };

      if (currentMode === 'sandbox') {
        headers['x-playground-test'] = 'true';
        headers['x-agent-id'] = 'browser-playground';
      } else {
        headers['x-agent-id'] = 'browser-agent';
        var receipt = receiptInput ? receiptInput.value.trim() : '';
        if (receipt) {
          headers['x-payment-receipt'] = receipt;
          headers['X-Payment'] = receipt;
        }
      }

      if (btn) btn.disabled = true;
      if (btnText) btnText.textContent = 'Executing...';
      var toolSelect = document.getElementById('pg-tool-select');
      var selTool = toolSelect ? toolSelect.value : 'unknown';
      if (window.trackAipagesEvent) {
        window.trackAipagesEvent('sandbox_test_run', { tool: selTool, mode: currentMode });
      }
      if (statusPill) {
        statusPill.className = 'pg-status-pill pg-status-idle';
        statusPill.textContent = 'Dispatching...';
      }

      var startTime = performance.now();

      try {
        var res = await fetch('/tool/' + encodeURIComponent(namespace), {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(parsedData)
        });

        var duration = Math.round(performance.now() - startTime);
        if (latencyEl) latencyEl.textContent = duration + ' ms';

        if (statusPill) {
          if (res.status >= 200 && res.status < 300) {
            statusPill.className = 'pg-status-pill pg-status-200';
            statusPill.textContent = currentMode === 'sandbox' ? '200 OK' : '200 OK, paid';
          } else if (res.status === 402) {
            statusPill.className = 'pg-status-pill pg-status-402';
            statusPill.textContent = '402 Payment Required';
          } else {
            statusPill.className = 'pg-status-pill pg-status-err';
            statusPill.textContent = res.status + ' ' + (res.statusText || 'Error');
          }
        }

        var contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          var data = await res.json();
          if (responseBox) responseBox.textContent = JSON.stringify(data, null, 2);
        } else {
          var text = await res.text();
          if (responseBox) responseBox.textContent = text;
        }
      } catch (err) {
        var durationErr = Math.round(performance.now() - startTime);
        if (latencyEl) latencyEl.textContent = durationErr + ' ms';
        if (statusPill) {
          statusPill.className = 'pg-status-pill pg-status-err';
          statusPill.textContent = 'Network Error';
        }
        if (responseBox) responseBox.textContent = '// Failed to dispatch request:\\n' + (err.message || 'Network error');
      } finally {
        if (btn) btn.disabled = false;
        if (btnText) {
          btnText.textContent = 'Send request';
        }
      }
    }

    async function connectWalletAndRunLive() {
      var btn = document.getElementById('btn-wallet-pay');
      var statusPill = document.getElementById('pg-status');
      var responseBox = document.getElementById('pg-response');
      var receiptInput = document.getElementById('pg-receipt-input');
      var selTool = document.getElementById('pg-tool-select')?.value || 'net.2xcel.aus.schema-sanitizer';
      var info = TOOL_MAP[selTool];

      if (!info || !info.isX402 || !(info.costUsdc > 0)) {
        if (responseBox) {
          responseBox.textContent = 'This tool is free. Press Send request.';
        }
        return;
      }

      var costFormatted = Number(info.costUsdc).toFixed(2);

      if (!window.ethereum) {
        if (responseBox) {
          responseBox.textContent = '// No Web3 wallet (MetaMask, Coinbase Wallet, or Rabby) detected in browser.\\n' +
            '// To execute live x402 on Base Mainnet directly from terminal:\\n\\n' +
            'curl -X POST "https://aipages.tech/tool/' + selTool + '" \\\\\\n' +
            '  -H "Content-Type: application/json" \\\\\\n' +
            '  -H "X-Payment: <YOUR_BASE_USDC_TX_HASH>" \\\\\\n' +
            '  -d \\'' + (document.getElementById('pg-payload')?.value || '{}') + '\\'';
        }
        alert('No browser wallet found. You can run the free tools, or paste a Base transaction hash.');
        return;
      }

      try {
        if (btn) btn.disabled = true;
        if (statusPill) {
          statusPill.className = 'pg-status-pill pg-status-idle';
          statusPill.textContent = 'Connecting Wallet...';
        }

        var accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
        if (!accounts || accounts.length === 0) throw new Error('No accounts authorized');
        var userAddress = accounts[0];

        // Ensure Base Mainnet (Chain ID 8453 = 0x2105)
        var chainId = await window.ethereum.request({ method: 'eth_chainId' });
        if (chainId !== '0x2105') {
          try {
            await window.ethereum.request({
              method: 'wallet_switchEthereumChain',
              params: [{ chainId: '0x2105' }],
            });
          } catch (switchError) {
            if (switchError.code === 4902) {
              await window.ethereum.request({
                method: 'wallet_addEthereumChain',
                params: [{
                  chainId: '0x2105',
                  chainName: 'Base Mainnet',
                  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
                  rpcUrls: ['https://mainnet.base.org'],
                  blockExplorerUrls: ['https://basescan.org'],
                }],
              });
            } else {
              throw switchError;
            }
          }
        }

        if (statusPill) statusPill.textContent = 'Sending $' + costFormatted + ' USDC on Base...';

        // ERC-20 transfer(to, amount): selector 0xa9059cbb
        // Recipient: 0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C
        var recipientPadded = '000000000000000000000000e57cb8c73c4000ea04ba0eb607228cbaec7f8e9c';
        var amountUnits = Math.round(Number(info.costUsdc) * 1000000);
        var amountPadded = amountUnits.toString(16).padStart(64, '0');
        var transferData = '0xa9059cbb' + recipientPadded + amountPadded;

        var txHash = await window.ethereum.request({
          method: 'eth_sendTransaction',
          params: [{
            from: userAddress,
            to: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
            data: transferData,
          }],
        });

        if (receiptInput) receiptInput.value = txHash;

        if (statusPill) statusPill.textContent = 'Waiting for Base confirmation...';
        if (responseBox) {
          responseBox.textContent = '// Payment Broadcast on Base Mainnet ($' + costFormatted + ' USDC)\\n' +
            '// Tx Hash: ' + txHash + '\\n' +
            '// BaseScan: https://basescan.org/tx/' + txHash + '\\n\\n' +
            '// Waiting for block confirmation before invoking gateway...';
        }

        // Poll eth_getTransactionReceipt until mined so the server receipt lookup does not race
        var receipt = null;
        for (var attempt = 0; attempt < 40; attempt++) {
          receipt = await window.ethereum.request({
            method: 'eth_getTransactionReceipt',
            params: [txHash],
          });
          if (receipt && receipt.blockNumber) break;
          await new Promise(function (resolve) { setTimeout(resolve, 1500); });
        }

        if (!receipt || !receipt.blockNumber) {
          if (statusPill) statusPill.textContent = 'Pending Confirmation';
          if (responseBox) {
            responseBox.textContent = '// Transaction broadcast but not yet confirmed after 60s.\\n' +
              '// Your txHash is saved in the Payment Receipt field above.\\n' +
              '// Once confirmed on BaseScan, press Send request.';
          }
          return;
        }

        if (receipt.status === '0x0') {
          throw new Error('Transaction reverted on Base Mainnet');
        }

        if (statusPill) statusPill.textContent = 'Confirmed on Base! Invoking tool...';
        await executeTool();
      } catch (err) {
        if (responseBox) {
          responseBox.textContent = '// Wallet Payment Error: ' + (err.message || err);
        }
        if (statusPill) {
          statusPill.className = 'pg-status-pill pg-status-err';
          statusPill.textContent = 'Payment Cancelled';
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    function copyResponse() {
      var box = document.getElementById('pg-response');
      var btn = document.getElementById('btn-copy-response');
      if (!box || !btn) return;
      var text = box.innerText || box.textContent;
      navigator.clipboard.writeText(text).then(function() {
        var orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(function() { btn.textContent = orig; }, 2000);
      });
    }

    function copyCurlSnippet(btn) {
      var select = document.getElementById('pg-tool-select');
      var namespace = select ? select.value : '';
      var textarea = document.getElementById('pg-payload');
      var payload = textarea ? textarea.value.trim() : '{}';
      var headerFlag = currentMode === 'sandbox' ? '-H "x-playground-test: true" ' : '';

      var curl = 'curl -X POST "https://aipages.tech/tool/' + namespace + '" \\\\\\n' +
        '  -H "Content-Type: application/json" \\\\\\n' +
        '  ' + headerFlag + '-H "x-agent-id: autonomous-agent" \\\\\\n' +
        "  -d '" + payload.replace(/'/g, "'\\\\''") + "'";

      copyText(btn, curl);
    }

    /* The four plain-language jobs */
    (function() {
      var JOBS = ${JSON.stringify(FREE_JOBS).replace(/</g, "\\u003c")};
      var BODY = {
        'parse-markdown': function(v) { return { url: v }; },
        'markdown-distill': function(v) { return { raw_markdown: v }; },
        'schema-sanitizer': function(v) { return { data: { text: v } }; },
        'gas-optimizer': function(v) { return { urgency: v }; }
      };
      var PLAIN = {
        'parse-markdown': function(r) { return r.markdown.replace(/^#+ /gm, ''); },
        'markdown-distill': function(r) { return r.cleaned_markdown.replace(/^#+ /gm, ''); },
        'schema-sanitizer': function(r) { return r.data.text; },
        'gas-optimizer': function(r) {
          return 'About ' + r.recommended.estimatedCostUsd + ' to send a payment.\\nThe network is ' + (r.congestion === 'low' ? 'quiet' : 'busy') + ' right now.';
        }
      };
      var $ = function(id) { return document.getElementById(id); };
      var job, run = 0;
      function sent() { $('p-in').textContent = JSON.stringify(BODY[job.slug]($('p-val').value), null, 2); }
      function reset() { run++; $('p-run').disabled = false; $('p-out').textContent = 'Your result will show up here.'; $('p-raw').textContent = 'Nothing yet.'; $('p-result').classList.remove('bad'); }
      function pick(i) {
        job = JOBS[i];
        $('p-label').textContent = job.label;
        $('p-field').innerHTML = job.kind === 'url' ? '<input id="p-val" type="url" required>'
          : job.kind === 'text' ? '<textarea id="p-val" required></textarea>'
          : '<select id="p-val"><option value="economy">Slow and cheapest</option><option value="standard">Normal</option><option value="immediate">As fast as possible</option></select>';
        $('p-val').value = job.sample;
        $('p-val').oninput = function() { sent(); reset(); };
        sent(); reset();
      }
      rolo($('p-jobs'), pick);
      pick(0);
      $('p-form').onsubmit = async function(e) {
        e.preventDefault();
        reset();
        var mine = run, now = job;
        $('p-run').disabled = true;
        $('p-out').textContent = 'Working on it...';
        var text, bad = false;
        try {
          var res = await fetch('/tool/net.2xcel.aus.' + now.slug, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-agent-id': 'browser-playground' },
            body: JSON.stringify(BODY[now.slug]($('p-val').value))
          });
          var data = await res.json();
          if (mine !== run) return;
          $('p-raw').textContent = JSON.stringify(data, null, 2);
          bad = !res.ok;
          text = bad ? 'That did not work. ' + (data.message || data.error || 'Please try again.') : PLAIN[now.slug](data.result || data) || 'It worked, but there was nothing left to show.';
        } catch (err) {
          bad = true;
          text = "We couldn't get an answer. Please try again.";
        }
        if (mine !== run) return;
        $('p-out').textContent = text;
        $('p-result').classList.toggle('bad', bad);
        $('p-run').disabled = false;
      };
    })();
  </script>
</body>
</html>`;
}
