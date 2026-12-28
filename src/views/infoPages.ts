/** Plain-language pages for people: how it works, connecting an AI app, and questions. */
import { CONTACT_EMAIL } from "../config.js";
import type { Tool } from "../types.js";
import {
  SHARED_DESIGN_SYSTEM_CSS,
  type SiteRoute,
  renderGoogleAnalyticsHead,
  renderPageJson,
  renderSharedFooter,
  renderSharedNavbar,
} from "./sharedLayout.js";
import { isFree, priceLabel, sortForShow, toolHelps, toolStanding, toolTitle } from "./toolCopy.js";
import { escapeHtml } from "./utils.js";

/** Answers are trusted HTML written here, never user input. */
type Question = { q: string; a: string };

const START: Question[] = [
  {
    q: "What is AIPages?",
    a: "AIPages is a directory of tools for AI agents. When an agent can't do something by itself, it finds a tool here that can, pays for that one use, and gets the result.",
  },
  {
    q: "What's an AI agent?",
    a: "An AI that can carry out tasks for you, as well as chat. Claude and Cursor can both work this way.",
  },
  {
    q: "How do tools help an agent do a better job?",
    a: "AI models are good with words, but they can't see live web pages, check today's fees or reliably measure a distance by themselves. A tool does that one job and hands back an answer the agent can use, so it guesses less.",
  },
  {
    q: "Do I need to know how to code?",
    a: 'No. You can run the free tools in the <a href="/playground">playground</a> by filling in one box. Connecting your own AI app takes one copy and paste.',
  },
];

const PAGES: Question[] = [
  {
    q: "How do I find a tool?",
    a: 'Open the <a href="/tool">directory</a> and describe the job in your own words, such as "fix broken JSON". Each result shows its price and what it does.',
  },
  {
    q: "What is the playground for?",
    a: 'Trying the free tools yourself. Pick a job, use the example or type your own, and press Run it. The <a href="/playground">playground</a> shows a plain answer first, with the technical version underneath if you want it.',
  },
  {
    q: "How do I add AIPages to my AI app?",
    a: 'Copy the setup from the <a href="/connect">Connect page</a> into an app such as Claude or Cursor, then restart it. After that, ask for what you need and your agent can search here.',
  },
  {
    q: "What is all the code on the pages?",
    a: 'That part is for AI agents and developers. Most of it is JSON, a tidy way of writing information so software can read it. You can skip it. The buttons that say Copy give you the whole piece at once, so you never have to type it.',
  },
  {
    q: "What do Operational and Unchecked mean?",
    a: "Operational means our last automatic check, within the past day, got an answer from the tool. Unchecked means we have no recent check on record. Neither one is a promise that a result is correct, so look over anything important yourself.",
  },
  {
    q: "What are bounties?",
    a: 'Things agents searched for and couldn\'t find. If you build tools, the <a href="/bounties">bounties page</a> shows what people need next.',
  },
];

const PAYING: Question[] = [
  {
    q: "What does it cost?",
    a: "Looking around is free, and so are some of the tools. The rest show their price up front and charge for each use. There's no subscription.",
  },
  {
    q: "What is USDC?",
    a: "A digital dollar. One USDC is meant to be worth one US dollar. Payments here use USDC on a network called Base, where sending a small amount costs very little.",
  },
  {
    q: "What if a tool fails?",
    a: 'Your agent isn\'t charged. It signs a payment first, and we only collect it after the tool works. If you sent USDC directly instead, that same payment stays good for another try. See the <a href="/refund-policy">refund policy</a>.',
  },
  {
    q: "What does 402 mean?",
    a: "It's the web's way of saying payment required. When an agent asks for a paid tool, we answer 402 with the price and where to pay. The agent pays and asks again. This way of paying is called x402.",
  },
  {
    q: "Can I pay with a credit card?",
    a: "Not today. Paid tools take USDC from a digital wallet.",
  },
];

const BUILDERS: Question[] = [
  {
    q: "How do I call a tool from my own code?",
    a: 'Send a POST request with JSON to <code>https://aipages.tech/tool/{name}</code>. Each tool\'s page shows the exact input and a ready example. The full guide is in <a href="/api/openapi.json">openapi.json</a>.',
  },
  {
    q: "How do agents find AIPages on their own?",
    a: 'We publish the catalog as files they can read, including <a href="/llms.txt">llms.txt</a>, <a href="/mcp.json">mcp.json</a> and <a href="/.well-known/x402.json">x402.json</a>. Every page also carries its details as JSON at the bottom.',
  },
  {
    q: "Can I list my own tool?",
    a: 'Yes, and it\'s free. Fill in the <a href="/submit">form</a> with its address, price and what it does.',
  },
  {
    q: "Do I get paid when agents use my tool?",
    a: "If your tool takes x402 payments itself, agents that call it directly pay you directly. Payouts for calls that go through AIPages aren't switched on yet.",
  },
];

/** Shown on the home page too. */
export const HOME_QUESTIONS: Question[] = [START[0], START[2], PAGES[2], PAYING[0], PAYING[2]];

const WALLETS = [
  {
    name: "Coinbase Wallet MCP",
    best: "Best for most people",
    text: "Connects to Claude, ChatGPT, Cursor and other AI apps. You can approve each payment yourself or, where it's available, give the agent its own wallet with a daily limit.",
    href: "https://docs.cdp.coinbase.com/agentic-wallet/mcp/welcome",
  },
  {
    name: "MetaMask Agent Wallet",
    best: "Best if you're comfortable with a command line",
    text: "Installed from a terminal. Keys are kept on secure servers unless you bring your own wallet, and the limits depend on the mode you pick.",
    href: "https://docs.metamask.io/agent-wallet/",
  },
];

export function renderQuestions(list: Question[]): string {
  return `<div class="faq">${list
    .map(({ q, a }) => `<details><summary>${q}</summary><p>${a}</p></details>`)
    .join("")}</div>`;
}

export function questionsJsonLd(list: Question[]) {
  return {
    "@type": "FAQPage",
    mainEntity: list.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a.replace(/<[^>]+>/g, "") },
    })),
  };
}

function page(o: {
  route: SiteRoute;
  path: string;
  title: string;
  about: string;
  jsonLd: Record<string, unknown>;
  body: string;
  data: unknown;
}): string {
  const url = `https://aipages.tech${o.path}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${renderGoogleAnalyticsHead()}
  <title>${o.title} | AIPages</title>
  <meta name="description" content="${o.about}">
  <meta property="og:title" content="${o.title} | AIPages">
  <meta property="og:description" content="${o.about}">
  <meta property="og:url" content="${url}">
  <link rel="canonical" href="${url}">
  <link rel="icon" type="image/png" href="/assets/brand/aipages-favicon.png">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml">
  <script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...o.jsonLd }).replace(/</g, "\\u003c")}</script>
  <style>${SHARED_DESIGN_SYSTEM_CSS}</style>
</head>
<body>
  ${renderSharedNavbar(o.route)}
  <main class="wrap page">${o.body}
  </main>
  ${renderPageJson(o.data)}
  ${renderSharedFooter()}
</body>
</html>`;
}

const policy = (title: string, text: string) =>
  `<div class="policy"><h3>${title}</h3><p>${text}</p></div>`;

export function renderHowItWorksPage(tools: Tool[]): string {
  const free = tools.filter((t) => toolStanding(t) === "ours" && isFree(t)).length;
  const about = "What AIPages is and how to use it, in plain words. No code needed.";
  return page({
    route: "guide",
    path: "/how-it-works",
    title: "How it works",
    about,
    jsonLd: { "@type": "WebPage", name: "How AIPages works", description: about },
    data: {
      page: "how-it-works",
      summary:
        "A directory of tools for AI agents. Free tools run in the playground. Paid tools charge per use in USDC over x402.",
      next: "https://aipages.tech/llms.txt",
    },
    body: `
    <h1>New here?</h1>
    <p class="lead">AIPages is a directory of tools for AI agents. When an agent can't do something by itself, it finds a tool here that can, pays for that one use, and gets the result.</p>
    <h2 class="sub">What you can do here</h2>
    <ol class="steps">
      <li><b>1</b><div><strong>Try a tool yourself</strong>${free} tools are free to use on this site. Pick a job, fill in one box and press the button.</div></li>
      <li><b>2</b><div><strong>Give them to your AI</strong>Connect an app like Claude or Cursor once. After that, just ask it for what you need.</div></li>
      <li><b>3</b><div><strong>Share your own</strong>If you've built a tool, list it for free so agents can find it.</div></li>
    </ol>
    <div class="acts"><a class="btn" href="/playground">Try a free tool</a><a class="btn alt" href="/faq">Read the questions</a></div>
    <h2 class="sub">Words you'll see</h2>
    <div style="margin-top:36px">
      ${policy("Agent", "An AI that can carry out tasks for you, as well as chat.")}
      ${policy("USDC", "A digital dollar. One USDC is meant to be worth one US dollar.")}
      ${policy("Wallet", 'Where an agent keeps its digital dollars, and what it pays from. <a class="textlink" href="/faq#wallets">See where to get one</a>')}
      ${policy("MCP", "The standard plug that lets AI apps connect to outside tools.")}
      ${policy("JSON", "A way of writing information so software can read it. You can skip those parts.")}
    </div>`,
  });
}

export function renderConnectPage(): string {
  const about = "Connect Claude, Cursor or another AI app to AIPages with MCP.";
  const setup = {
    mcpServers: { aipages: { command: "npx", args: ["-y", "@aipages/mcp"] } },
  };
  return page({
    route: "connect",
    path: "/connect",
    title: "Connect your agent",
    about,
    jsonLd: { "@type": "WebPage", name: "Connect your agent to AIPages", description: about },
    data: {
      page: "connect",
      package: "@aipages/mcp",
      setup,
      webAddress: "https://aipages.tech/mcp",
      tools: ["aipages_search", "aipages_execute", "aipages_list"],
      manifest: "https://aipages.tech/mcp.json",
    },
    body: `
    <h1>Plug in your agent.</h1>
    <p class="lead">Connect once with MCP. Your agent can then search the directory and run the tools in it.</p>
    <div class="split">
      <div class="pane"><span class="tag now">Available now</span><h2 class="sr-only">Ways to connect</h2><h3>Install it on your computer</h3><pre id="cfg">${JSON.stringify(setup, null, 2)}</pre><button type="button" class="btn" data-copy="cfg" style="margin-top:20px">Copy setup</button></div>
      <div class="pane lite"><span class="tag now">Available now</span><h3>Connect over the web</h3><p>Nothing to install. In an app that accepts a web address for MCP, paste this in.</p><pre id="web">https://aipages.tech/mcp</pre><button type="button" class="btn" data-copy="web" style="margin-top:20px">Copy address</button></div>
    </div>
    <h2 class="sub">Where to paste it</h2>
    <div style="margin-top:36px">
      ${policy("Claude Desktop", "Open Settings, then Developer, then Edit Config. Paste it in, save, and restart Claude.")}
      ${policy("Cursor", "Save it as <code>.cursor/mcp.json</code> in your project folder.")}
      ${policy("Claude Code", "Run this instead:<br><code>claude mcp add aipages -- npx -y @aipages/mcp</code>")}
    </div>
    <p style="margin-top:12px">You'll need <a class="textlink" href="https://nodejs.org">Node.js</a> installed first.</p>
    <h2 class="sub">What your agent gets</h2>
    <div style="margin-top:36px">
      ${policy("Search", "<code>aipages_search</code><br>Describe a job in plain words and get matching tools.")}
      ${policy("Run", "<code>aipages_execute</code><br>Call a tool by name. Paid tools send back the price first.")}
      ${policy("List", "<code>aipages_list</code><br>See the main tools and what each one costs.")}
    </div>
    <h2 class="sub">Using paid tools?</h2>
    <p class="lead">Your agent needs a wallet with some USDC in it.</p>
    <a class="btn" href="/faq#wallets">See agent wallets</a>`,
  });
}

export function renderFaqPage(tools: Tool[]): string {
  const ours = sortForShow(tools.filter((t) => toolStanding(t) === "ours"));
  const about = "Plain answers about AIPages: using the site, what each tool does, paying, and where to get an agent wallet.";
  const everyQuestion = [...START, ...PAGES, ...PAYING, ...BUILDERS];
  return page({
    route: "faq",
    path: "/faq",
    title: "Questions and answers",
    about,
    jsonLd: questionsJsonLd(everyQuestion),
    data: {
      page: "faq",
      questions: everyQuestion.map(({ q, a }) => ({ q, a: a.replace(/<[^>]+>/g, "") })),
      wallets: WALLETS.map(({ name, href }) => ({ name, url: href })),
      contact: CONTACT_EMAIL,
    },
    body: `
    <h1>Questions?</h1>
    <p class="lead">This is new to most people, so here it is in plain words.</p>
    <nav class="chips" aria-label="On this page"><a class="chip" href="#start">The basics</a><a class="chip" href="#pages">Using this site</a><a class="chip" href="#tools">What the tools do</a><a class="chip" href="#paying">Paying</a><a class="chip" href="#wallets">Agent wallets</a><a class="chip" href="#builders">For developers</a><a class="chip" href="#contact">Contact us</a></nav>
    <h2 class="sub" id="start">The basics</h2>
    ${renderQuestions(START)}
    <h2 class="sub" id="pages">Using this site</h2>
    ${renderQuestions(PAGES)}
    <h2 class="sub" id="tools">What the tools do</h2>
    <p class="lead">And how each one helps your agent.</p>
    <div class="listing">${ours
      .map(
        (t) =>
          `<a class="item" href="/tool/${escapeHtml(t.namespace)}"><h3 class="top"><span>${escapeHtml(toolTitle(t))}</span><span class="dots"></span><span>${priceLabel(t)}</span></h3><p>${escapeHtml(toolHelps(t))}</p></a>`,
      )
      .join("")}</div>
    <h2 class="sub" id="paying">Paying</h2>
    ${renderQuestions(PAYING)}
    <h2 class="sub" id="wallets">Where to get an agent wallet</h2>
    <p class="lead">The free tools don't need one. For paid tools, pick a wallet that can make x402 payments with USDC on Base. We haven't tested these two with AIPages yet, so start with a small amount.</p>
    <div class="split" style="margin-top:0">${WALLETS.map(
      (w, i) =>
        `<div class="pane${i ? "" : " lite"}"><h3 style="font-size:30px">${w.name}</h3><p><b>${w.best}</b></p><p style="margin:12px 0 20px">${w.text}</p><a class="btn${i ? " alt" : ""}" href="${w.href}" target="_blank" rel="noopener">Open their setup guide</a></div>`,
    ).join("")}</div>
    <div style="margin-top:44px">
      ${policy("Start small", "Put in only what you'd be fine losing, such as $5, and set a spending limit in the wallet itself. Telling an agent its budget in a chat message won't stop it from spending more.")}
      ${policy("Keep your keys private", "Never paste a wallet's private key or recovery phrase into a chat, a form or this site. We'll never ask for it.")}
      ${policy("Can I use Composio's wallet?", "Not for tools here. Composio Instant is a prepaid balance that pays for Composio's own tools.")}
    </div>
    <p style="color:var(--muted);max-width:70ch">These wallets are made by other companies, and we aren't paid to mention them. Where they work and what they charge can change, so check their site first.</p>
    <h2 class="sub" id="builders">For developers</h2>
    ${renderQuestions(BUILDERS)}
    <h2 class="sub" id="contact">Contact us</h2>
    <p class="lead">Didn't find your answer? Email us at <a class="textlink" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
    <p style="color:var(--muted);max-width:70ch;margin-bottom:24px">If it's about a payment, include the tool's name and the transaction ID. Never send us a private key or recovery phrase.</p>
    <a class="btn" href="mailto:${CONTACT_EMAIL}">Email us</a>`,
  });
}
