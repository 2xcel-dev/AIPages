import { CONTACT_EMAIL } from "../config.js";
import { escapeHtml } from "./utils.js";

/**
 * Convert raw snake_case or kebab-case tool identifiers into clean human titles
 * while preserving acronyms (AUS, API, JSON, JWT, AST, PII, IP, SEC, ZK, MCP, WebRTC, GraphQL).
 */
export function formatHumanToolTitle(rawName: string): string {
  if (!rawName) return "Agent Tool";
  if (rawName.includes(" ") && /[A-Z]/.test(rawName)) {
    return rawName;
  }
  const acronyms: Record<string, string> = {
    aus: "AUS",
    api: "API",
    json: "JSON",
    jwt: "JWT",
    ast: "AST",
    pii: "PII",
    ip: "IP",
    sec: "SEC",
    zk: "ZK",
    mcp: "MCP",
    webrtc: "WebRTC",
    graphql: "GraphQL",
    x402: "x402",
    edgar: "EDGAR",
    llm: "LLM",
  };
  return rawName
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (acronyms[lower]) return acronyms[lower];
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

/**
 * Map canonical tools to their dedicated Google Flow promotional artwork.
 */
export function getFlowArtworkForTool(nameOrNamespace: string): string | null {
  const lower = (nameOrNamespace || "").toLowerCase();
  if (lower.includes("schema") && lower.includes("sanitizer")) {
    return "/assets/flow/flow-03-schema-sanitizer.jpg";
  }
  if (lower.includes("financial") && lower.includes("audit")) {
    return "/assets/flow/flow-04-financial-audit.jpg";
  }
  if (lower.includes("verification") && lower.includes("oracle")) {
    return "/assets/flow/flow-05-verification-oracle.jpg";
  }
  if (lower.includes("geospatial") && lower.includes("verifier")) {
    return "/assets/flow/flow-06-geospatial-verifier.jpg";
  }
  return null;
}

export const GA_MEASUREMENT_ID = process.env.GA_MEASUREMENT_ID || "G-8PFNRPF585";
export const GTM_CONTAINER_ID = process.env.GTM_CONTAINER_ID || "GTM-K4WQVH76";

/**
 * Render Google Analytics 4 (GA4) and Google Tag Manager tracking snippets.
 */
export function renderGoogleAnalyticsHead(): string {
  const gaId = GA_MEASUREMENT_ID;
  const gtmId = GTM_CONTAINER_ID;
  if (!gaId && !gtmId) return "";

  const primaryId = gaId || gtmId;
  return `  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=${escapeHtml(primaryId)}"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', '${escapeHtml(primaryId)}');${gtmId && gtmId !== primaryId ? `\n    gtag('config', '${escapeHtml(gtmId)}');` : ""}
    window.trackAipagesEvent = function(name, params) {
      if (typeof window.gtag === 'function') {
        window.gtag('event', name, params || {});
      }
    };
  </script>`;
}

/**
 * Shared colors, type and building blocks for every page. The first :root line keeps
 * the older token names alive for pages that still use them, such as the dashboard.
 */
export const SHARED_DESIGN_SYSTEM_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800;900&family=Geist+Mono:wght@400;500;600&display=swap');
  :root{
    --bg:#0B0A07;--card-bg:#17140D;--card-surface:#17140D;--border:#3D3425;--border-light:#3D3425;--text:#F3E9D2;--text-muted:#BFAE8C;--text-dim:#BFAE8C;
    --primary:#F59E0B;--primary-bright:#FFD000;--healthy:#7EE2A8;--degraded:#FFD000;--failing:#FF8A65;--unchecked:#BFAE8C;--radius:12px;--font-mono:"Geist Mono",ui-monospace,monospace;
    --ink:#0B0A07;--ink2:#17140D;--line:#3D3425;--paper:#F3E9D2;--amber:#F59E0B;--yellow:#FFD000;--rust:#E8590C;--muted:#BFAE8C;--pad:clamp(20px,4vw,64px);--mono:"Geist Mono",ui-monospace,monospace}
  *{box-sizing:border-box;margin:0}
  body{background:var(--ink);color:var(--paper);font:400 17px/1.5 Geist,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
  a{color:inherit;text-decoration:none}
  button,input,select,textarea{font:inherit;color:inherit}
  html{scroll-padding-top:90px;scroll-behavior:smooth}
  body{min-width:300px;overflow-wrap:break-word}
  code,pre{font-family:var(--mono)}
  .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
  :focus-visible{outline:3px solid var(--yellow);outline-offset:3px}
  h1,h2,h3{line-height:.95;letter-spacing:-.045em;font-weight:800;text-wrap:balance}
  h1{font-size:clamp(60px,8.7vw,168px)}
  h2{font-size:clamp(40px,5.6vw,92px)}
  .wrap{padding-inline:var(--pad);max-width:1600px;margin-inline:auto}
  .lead{font-size:clamp(18px,1.5vw,22px);color:var(--muted);max-width:54ch}
  .mono{font-family:var(--mono)}

  /* nav: hangs from the top edge */
  .nav{position:sticky;top:0;z-index:50;display:flex;justify-content:center;align-items:start;height:0}
  .notch{height:64px;display:flex;align-items:center;gap:6px;padding:0 10px 0 24px;background:var(--paper);color:var(--ink);border-radius:0 0 20px 20px;box-shadow:0 12px 40px #000a}
  .logo{font-weight:900;font-size:21px;letter-spacing:-.05em;margin-right:18px}
  .links{display:flex;gap:6px}
  .links a{padding:9px 13px;border-radius:10px;font-weight:500;font-size:15px}
  .links a:hover{background:#0001}
  .links a[aria-current]{background:var(--ink);color:var(--paper)}
  .menu{display:none}

  /* buttons: solid key that presses in */
  .btn{display:inline-flex;align-items:center;gap:10px;min-height:52px;padding:0 24px;border:2px solid #000;border-radius:12px;background:var(--amber);color:#0B0A07;font-weight:700;cursor:pointer;box-shadow:0 6px 0 #8A5200;transition:transform .12s,box-shadow .12s,background .12s;white-space:nowrap}
  .btn:hover{background:var(--yellow)}
  .btn:active{transform:translateY(6px);box-shadow:0 0 0 #8A5200}
  .btn[hidden]{display:none}
  .btn.alt{background:var(--paper);box-shadow:0 6px 0 #8F8267}
  .btn.alt:hover{background:#fff}
  .btn.sm{min-height:42px;padding:0 16px;font-size:15px;box-shadow:0 4px 0 #8A5200;margin-left:10px}
  .btn.sm:active{transform:translateY(4px);box-shadow:none}

  /* search */
  .search{display:flex;gap:10px;align-items:center;background:var(--paper);color:var(--ink);border-radius:18px;padding:10px 10px 14px 24px;max-width:820px;box-shadow:0 24px 80px #f59e0b30}
  .search input{flex:1;width:0;min-width:0;height:52px;border:0;background:none;font-size:clamp(17px,1.5vw,21px);font-weight:500;outline:0}
  .search:focus-within{outline:3px solid var(--yellow);outline-offset:4px}
  .search input::placeholder{color:#6B5F47}
  .chips{display:flex;flex-wrap:wrap;gap:8px}
  .chip{border:1px solid var(--line);background:none;border-radius:99px;padding:9px 16px;font-size:15px;cursor:pointer}
  .chip:hover{border-color:var(--amber)}
  .chip[aria-pressed=true]{background:var(--amber);border-color:var(--amber);color:var(--ink);font-weight:600}

  /* home */
  .hero{padding-top:clamp(120px,17vh,190px);padding-bottom:40px}
  .hero h1 em{font-style:normal;color:var(--amber)}
  .hero-low{display:grid;grid-template-columns:minmax(0,820px) minmax(260px,1fr);gap:clamp(28px,5vw,80px);margin-top:clamp(32px,5vh,56px);align-items:start}
  .hero-low .chips{margin-top:20px}

  /* the drawer */
  .drawer{position:relative}
  .stage{position:sticky;top:0;height:100vh;height:100svh;overflow:hidden;display:grid;place-items:end center;perspective:1500px;perspective-origin:50% 10%;padding-bottom:13vh}
  .stage::after{content:"";position:absolute;inset:auto 0 0;height:15vh;background:linear-gradient(var(--ink2),#050402);border-top:3px solid var(--line);z-index:5}
  .deck{position:relative;width:min(860px,86vw);height:min(460px,56svh);transform-style:preserve-3d}
  .dcard{position:absolute;inset:0;border-radius:18px;padding:clamp(20px,3vw,40px);display:flex;flex-direction:column;justify-content:space-between;color:var(--ink);transform-origin:50% 100%;backface-visibility:hidden;will-change:transform;box-shadow:0 -10px 40px #0007}
  .dcard::before{content:attr(data-tab);position:absolute;bottom:calc(100% - 1px);left:var(--tab);background:inherit;padding:8px 18px 6px;border-radius:12px 12px 0 0;font-weight:700;font-size:15px}
  .dcard h3{font-size:clamp(38px,6.4vw,92px)}
  .dcard p{max-width:36ch;font-size:clamp(16px,1.5vw,20px);font-weight:500;line-height:1.35}
  .dcard .row{display:flex;justify-content:space-between;align-items:end;gap:20px}
  .price{font-weight:800;font-size:clamp(28px,3.6vw,52px);letter-spacing:-.04em;line-height:1;white-space:nowrap}
  .count{position:absolute;z-index:6;bottom:4.5vh;left:var(--pad);right:var(--pad);display:flex;justify-content:space-between;align-items:center;font-weight:600}
  .count a{text-decoration:underline;text-underline-offset:4px}

  /* pay */
  .pay{padding-block:clamp(96px,14vh,170px)}
  .pay ol{list-style:none;padding:0;margin-top:clamp(40px,7vh,80px)}
  .pay li{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:24px;padding:26px 0;border-top:1px solid var(--line);align-items:baseline}
  .pay li b{font-size:clamp(26px,3vw,44px);letter-spacing:-.035em;line-height:1.05}
  .pay li code{font-family:var(--mono);font-size:15px;color:var(--amber);overflow-wrap:anywhere}

  .agent{background:var(--amber);color:var(--ink);padding-block:clamp(80px,12vh,140px)}
  .agent h2{max-width:14ch}
  .copy{display:flex;gap:12px;align-items:center;margin-top:40px;background:var(--ink);color:var(--paper);border-radius:16px;padding:12px 12px 16px 22px;max-width:760px}
  .copy code{flex:1;font-family:var(--mono);font-size:clamp(14px,1.3vw,17px);overflow-wrap:anywhere}
  .sell{padding-block:clamp(90px,14vh,160px);display:grid;grid-template-columns:1.3fr 1fr;gap:48px;align-items:end}
  .sell .btn{margin-top:28px}

  /* shared blocks */
  .steps{list-style:none;padding:0;margin:44px 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}
  .steps li{border-radius:18px;padding:28px;color:var(--ink);min-height:250px;display:flex;flex-direction:column;gap:44px}
  .steps li:nth-child(1){background:var(--paper)}.steps li:nth-child(2){background:var(--yellow)}.steps li:nth-child(3){background:var(--amber)}
  .steps b{font-size:72px;font-weight:900;line-height:.8;letter-spacing:-.05em}
  .steps strong{display:block;font-size:25px;line-height:1.1;letter-spacing:-.03em;margin-bottom:8px}
  .sub{margin-top:clamp(72px,11vh,120px)}
  .sub+.lead{margin:20px 0 0}
  .block{position:relative;background:var(--ink2);border-radius:18px;padding:24px;margin-top:28px}
  .block pre{font:500 15px/1.65 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere;color:var(--paper)}
  .block .btn{margin-top:20px}
  .tag{display:inline-block;border-radius:8px;padding:5px 11px;font-size:15px;font-weight:700;margin-bottom:16px}
  .tag.now{background:#7EE2A8;color:#06200F}.tag.soon{background:var(--ink);color:var(--paper)}
  .form{display:grid;grid-template-columns:1fr 1fr;gap:22px;max-width:980px}
  .form label{display:grid;gap:8px;font-weight:600}
  .form .full{grid-column:1/-1}
  .form input,.form textarea,.form select{width:100%;background:var(--paper);color:var(--ink);border:2px solid #000;border-radius:12px;padding:13px 16px;font-weight:500}
  .form textarea{min-height:170px;font-family:var(--mono);font-size:15px}
  .policy{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:16px 48px;padding:30px 0;border-top:1px solid var(--line)}
  .policy h2,.policy h3{font-size:clamp(26px,2.8vw,42px)}
  .policy p{max-width:60ch;color:var(--muted)}
  .faq{margin-top:36px;border-bottom:1px solid var(--line)}
  .faq details{border-top:1px solid var(--line)}
  .faq summary{cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:20px;padding:24px 0;font-size:clamp(20px,2vw,28px);font-weight:700;letter-spacing:-.03em;line-height:1.2}
  .faq summary::-webkit-details-marker{display:none}
  .faq summary::after{content:"+";color:var(--amber);line-height:1}
  .faq [open] summary::after{content:"\\2212"}
  .faq summary:hover{color:var(--amber)}
  .faq p{max-width:66ch;padding:0 0 28px;color:var(--muted);font-size:18px}
  .faq a{color:var(--paper);text-decoration:underline;text-underline-offset:4px}
  .machine{border-top:1px solid var(--line);padding-block:40px}
  .machine summary{cursor:pointer;font-size:clamp(24px,2.6vw,38px);font-weight:800;letter-spacing:-.04em;line-height:1.1}
  .machine summary::marker{color:var(--amber)}
  .machine .block pre{max-height:460px;overflow:auto}

  /* playground */
  .stepname{font-size:clamp(24px,2.4vw,34px);letter-spacing:-.035em;line-height:1.15;margin:56px 0 20px}
  .stepname span{color:var(--amber);margin-right:.35em}
  .rolo{--tab:52px;max-width:760px;perspective:1100px}
  .rolo-deck{position:relative;height:calc(var(--back)*var(--tab) + 236px)}
  .rc{position:absolute;inset:0 0 auto;height:236px;border-radius:16px;color:var(--ink);background:var(--c);box-shadow:0 -6px 18px #0006;transform-origin:50% 0;transform:translateY(calc((var(--back) - var(--d))*var(--tab))) scale(calc(1 - var(--d)*.035));z-index:calc(20 - var(--d));transition:transform .32s cubic-bezier(.2,.8,.2,1);display:flex;flex-direction:column;overflow:hidden}
  .rc:nth-child(5n+1){--c:var(--yellow)}.rc:nth-child(5n+2){--c:var(--paper)}.rc:nth-child(5n+3){--c:var(--amber)}.rc:nth-child(5n+4){--c:#D3C197}.rc:nth-child(5n){--c:#F07A35}
  .rc.far{visibility:hidden}
  .rc.flip{animation:flip .34s cubic-bezier(.2,.8,.2,1)}
  @keyframes flip{from{transform:translateY(calc(var(--back)*var(--tab))) rotateX(55deg)}}
  .rc>button{flex:none;height:var(--tab);width:100%;padding:0 22px;border:0;background:none;color:inherit;text-align:left;font:inherit;font-size:20px;font-weight:700;letter-spacing:-.025em;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rc>button:focus-visible{outline:3px solid var(--ink);outline-offset:-6px;border-radius:14px}
  .rc:not(.on)>button:hover{text-decoration:underline;text-underline-offset:4px}
  .rc.on>button{font-size:28px;height:68px;padding-top:12px;cursor:default}
  .rc-body{padding:4px 22px 24px;flex:1;display:flex;flex-direction:column;justify-content:space-between;align-items:start;gap:16px}
  .rc-body p{font-size:18px;line-height:1.45;max-width:46ch}
  .rolo-nav{display:flex;align-items:center;gap:12px;margin-top:20px;font-weight:600}
  .rolo-nav button,.tabs button{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line);background:none;color:var(--paper);font:inherit;font-weight:600;cursor:pointer}
  .rolo-nav button:hover,.tabs button:hover{border-color:var(--amber)}
  .rolo-nav span{margin-left:auto;color:var(--muted)}
  .tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:24px}
  .tabs [aria-pressed=true]{background:var(--paper);color:var(--ink);border-color:var(--paper)}
  .field{display:grid;gap:10px;font-weight:600;max-width:760px}
  .field input,.field textarea,.field select{width:100%;background:var(--paper);color:var(--ink);border:2px solid #000;border-radius:12px;padding:15px 18px;font-weight:500;font-size:18px}
  .field textarea{min-height:170px;resize:vertical;line-height:1.5}
  .result{background:var(--paper);color:var(--ink);border-radius:18px;padding:28px;max-width:760px;min-height:130px}
  .result p{white-space:pre-wrap;overflow-wrap:anywhere;font-size:19px;line-height:1.5}
  .result small{display:block;font-size:15px;margin-top:18px;color:#5C4E33}
  .codeview{margin-top:36px}.codeview summary{cursor:pointer;font-weight:600;color:var(--muted)}
  .textlink{text-decoration:underline;text-underline-offset:4px;font-weight:600}

  /* inner pages */
  .page{padding-top:clamp(120px,16vh,170px);padding-bottom:120px}
  .page .lead{margin:24px 0 36px}
  .bar{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;margin-bottom:44px}
  .listing{column-gap:72px;columns:2 480px}
  .item{display:block;break-inside:avoid;padding:16px 0}
  .item .top{display:flex;align-items:baseline;gap:10px;font-weight:700;font-size:23px;letter-spacing:-.03em}
  .item .dots{flex:1;border-bottom:3px dotted var(--line);transform:translateY(-5px)}
  .item:hover .top{color:var(--amber)}
  .item:hover .dots{border-color:var(--amber)}
  .item p{color:var(--muted);font-size:16px;max-width:52ch}
  .empty{font-size:22px;color:var(--muted)}
  .split{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:40px}
  .pane{background:var(--ink2);border-radius:18px;padding:24px;min-width:0}
  .pane.lite{background:var(--paper);color:var(--ink)}
  .pane h3{font-size:20px;letter-spacing:-.02em;margin-bottom:16px;line-height:1.2}
  .pane pre,.pane textarea{font:500 15px/1.65 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere}
  .pane textarea{width:100%;min-height:210px;border:0;background:none;resize:vertical}
  .tool-head{display:flex;justify-content:space-between;align-items:end;gap:32px;flex-wrap:wrap}
  .tool-head .price{font-size:clamp(48px,7vw,110px);color:var(--amber)}
  .acts{display:flex;gap:14px;flex-wrap:wrap;margin-top:8px}
  .picker{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
  select{background:var(--paper);color:var(--ink);height:52px;border-radius:12px;border:2px solid #000;padding:0 16px;font-weight:600;max-width:100%}
  .job{display:grid;grid-template-columns:auto 1fr auto;gap:clamp(16px,3vw,48px);align-items:center;padding:28px 0;border-top:1px solid var(--line)}
  .job .price{color:var(--amber);min-width:4ch}
  .job b{font-size:clamp(20px,2vw,28px);letter-spacing:-.03em;line-height:1.15;display:block}
  .job span{color:var(--muted)}
  .sample{display:inline-block;background:var(--paper);color:var(--ink);padding:6px 12px;border-radius:8px;font-weight:600;font-size:15px;margin-bottom:24px}
  .cap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:24px;padding:30px 0;border-top:1px solid var(--line)}
  .cap h2{font-size:clamp(32px,4.4vw,68px)}
  .cap div{display:flex;flex-wrap:wrap;gap:8px;align-content:start}
  .site-footer{border-top:1px solid var(--line);padding-block:72px 64px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:56px clamp(40px,7vw,110px)}
  .site-footer .logo{font-size:clamp(48px,5.4vw,84px);line-height:1}
  .brand p{color:var(--muted);max-width:44ch;margin:20px 0 26px}
  .social{display:flex;gap:10px}
  .social a{width:48px;height:48px;border-radius:12px;border:1px solid var(--line);display:grid;place-items:center;color:var(--paper)}
  .social a:hover{border-color:var(--amber)}
  .site-footer .logo:hover,.social a:hover{color:var(--amber)}
  .brand .contact{margin:26px 0 0;color:var(--paper)}
  .brand .fine{font-size:15px;margin:26px 0 0}

  @media(max-width:820px){
    .notch{width:100%;border-radius:0 0 18px 18px;padding:0 10px 0 20px;flex-wrap:wrap;height:auto;min-height:62px;align-content:start}
    .logo{margin-right:auto}
    .menu{display:block;border:0;background:none;font-weight:600;padding:12px;cursor:pointer}
    .links,.notch .btn{display:none}
    .notch.open{padding-bottom:18px}
    .notch.open .links{display:grid;gap:0;width:100%}
    .links a{font-size:26px;font-weight:700;letter-spacing:-.03em}
    .notch.open .btn{display:inline-flex;margin:10px 0 0 10px}
    h1{font-size:clamp(52px,16.5vw,110px)}
    .hero-low,.sell,.split,.cap,.pay li,.steps,.form,.policy,.site-footer{grid-template-columns:minmax(0,1fr)}
    .steps li{min-height:200px}
    .pay li{gap:8px}
    .search{padding-left:18px}
    .search .btn{padding:0 16px}
    .dcard .row{flex-direction:column;align-items:start}
    .job{grid-template-columns:1fr auto}
    .job .btn{grid-column:1/-1;justify-self:start}
  }
  @media(prefers-reduced-motion:reduce){
    .drawer{height:auto!important}
    .stage{position:static;height:auto;display:block;perspective:none;padding:40px 0;overflow:visible}
    .stage::after{display:none}
    .deck{height:auto;margin:auto;display:grid;gap:52px}
    .dcard{position:relative;transform:none!important;opacity:1!important;visibility:visible!important;min-height:300px}
    .count{position:static;padding:24px var(--pad)}
    .btn,.rc{transition:none}
    .rc.flip{animation:none}
  }
`;

export type SiteRoute =
  | "home" | "directory" | "capabilities" | "submit" | "legal" | "tool"
  | "playground" | "bounties" | "dashboard" | "guide" | "connect" | "faq";

export function renderSharedNavbar(activeRoute: SiteRoute): string {
  const link = (href: string, label: string, route: SiteRoute) =>
    `<a href="${href}"${activeRoute === route ? ' aria-current="page"' : ""}>${label}</a>`;
  return `
  <header class="nav"><nav class="notch" id="notch" aria-label="Main">
    <a class="logo" href="/">AIPages</a>
    <button type="button" class="menu" aria-expanded="false" aria-controls="notch">Menu</button>
    <div class="links">
      ${link("/tool", "Directory", "directory")}
      ${link("/playground", "Playground", "playground")}
      ${link("/bounties", "Bounties", "bounties")}
      ${link("/capabilities", "Capabilities", "capabilities")}
      ${link("/how-it-works", "How it works", "guide")}
      ${link("/faq", "FAQ", "faq")}
    </div>
    <a class="btn sm" href="/connect">Connect agent</a>
  </nav></header>`;
}

/**
 * A stack of cards the visitor flips through. The inline values lay the stack out before
 * the script in the footer runs. The caller escapes the card text.
 */
export function renderRoloCards(cards: { title: string; body: string }[]): string {
  const back = Math.min(3, cards.length - 1);
  return `<div class="rolo-deck" style="--back:${back}">${cards
    .map(
      (c, i) =>
        `<div class="rc${i ? "" : " on"}${i > back ? " far" : ""}" style="--d:${Math.min(i, back)}"><button type="button">${c.title}</button><div class="rc-body">${c.body}</div></div>`,
    )
    .join("")}</div>`;
}

/** The same page as data, so an agent reading the HTML does not have to parse the layout. */
export function renderPageJson(data: unknown, open = false): string {
  return `
  <section class="machine wrap" aria-label="This page as JSON"><details${open ? " open" : ""}><summary>This page, for agents</summary>
    <div class="block"><pre id="page-json" tabindex="0">${escapeHtml(JSON.stringify(data, null, 2))}</pre><button type="button" class="btn" data-copy="page-json">Copy JSON</button></div>
  </details></section>`;
}

const FOOTER_STACKS: { label: string; open: string; cards: [string, string, string][] }[] = [
  {
    label: "Explore",
    open: "Open page",
    cards: [
      ["How it works", "New to this? Start here.", "/how-it-works"],
      ["FAQ", "Plain answers, and where to get a wallet.", "/faq"],
      ["Directory", "Every tool, with its price.", "/tool"],
      ["Playground", "Try the free tools yourself.", "/playground"],
      ["Bounties", "Jobs you can build a tool for and get paid.", "/bounties"],
      ["Capabilities", "Tools grouped by what they do.", "/capabilities"],
      ["MCP", "Connect your AI app to every tool.", "/connect"],
      ["List a tool", "Add your own tool for free.", "/submit"],
    ],
  },
  {
    label: "Files for agents",
    open: "Open file",
    cards: [
      ["llms.txt", "A short summary of the site for AI models.", "/llms.txt"],
      ["llms-full.txt", "The full catalog in one text file.", "/llms-full.txt"],
      ["mcp.json", "Tells MCP apps what is here.", "/mcp.json"],
      ["x402.json", "Prices and payment details for each tool.", "/.well-known/x402.json"],
      ["agent.json", "Introduces AIPages to other agents.", "/.well-known/agent.json"],
      ["agents.json", "Lists the agents behind the tools.", "/.well-known/agents.json"],
      ["openapi.json", "The technical guide to every web address we offer.", "/api/openapi.json"],
      ["Tools API", "The live tool list, as data.", "/api/tools"],
      ["feed.json", "A feed of tool listings.", "/api/feed.json"],
      ["mcp-actions.json", "Actions an agent can take on this site.", "/mcp-actions.json"],
      ["agent-permissions.json", "What agents are allowed to do here.", "/agent-permissions.json"],
      ["sitemap.xml", "Every page on the site, for search engines.", "/sitemap.xml"],
    ],
  },
  {
    label: "Policies",
    open: "Open page",
    cards: [
      ["Privacy", "What we keep, and what we never store.", "/privacy"],
      ["Refunds", "When you get your money back.", "/refund-policy"],
      ["Terms", "The rules for using AIPages.", "/terms"],
      ["Status", "Check that the service is running.", "/health"],
    ],
  },
];

export function renderSharedFooter(): string {
  const tabs = FOOTER_STACKS.map(
    (s, i) => `<button type="button" aria-pressed="${i === 0}">${s.label}</button>`,
  ).join("");
  const stacks = FOOTER_STACKS.map(
    (s, i) => `
      <nav class="rolo" aria-label="${s.label}"${i ? " hidden" : ""}>${renderRoloCards(
        s.cards.map(([title, text, href]) => ({
          title,
          body: `<p>${text}</p><a class="btn alt" href="${href}" aria-label="Open ${title}">${s.open}</a>`,
        })),
      )}</nav>`,
  ).join("");
  return `
  <footer class="site-footer wrap">
    <div class="brand"><a class="logo" href="/">AIPages</a>
      <p>The API marketplace and cross-protocol discovery registry built for autonomous AI agents and human developers. Instant USDC micro-payments on Base Mainnet via HTTP 402.</p>
      <div class="social"><a href="https://github.com/2xcel-dev/AIPages" target="_blank" rel="noopener" aria-label="GitHub Repository" title="GitHub Repository"><svg width="21" height="21" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg></a>
        <a href="/llms.txt" aria-label="LLM Discovery Manifest" title="LLM Discovery Manifest"><svg width="21" height="21" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></a>
        <a href="/api/openapi.json" aria-label="OpenAPI 3.1 Specification" title="OpenAPI 3.1 Specification"><svg width="21" height="21" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg></a></div>
      <p class="contact"><b>Contact us</b><br><a class="textlink" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>
      <p class="fine">&copy; ${new Date().getFullYear()} AIPages.tech powered by 2xcel Digital Media</p>
    </div>
    <div>
      <div class="tabs" role="group" aria-label="Footer sections">${tabs}</div>${stacks}
    </div>
  </footer>
  <noscript><style>.rolo[hidden]{display:block}.rolo-deck{height:auto}.rc,.rc.far{position:static;transform:none;visibility:visible;height:auto;margin-bottom:8px}.tabs{display:none}.links{display:flex;flex-wrap:wrap}</style></noscript>
  <script>
function rolo(el,pick){
  const cards=[...el.querySelectorAll(".rc")],n=cards.length,back=Math.min(3,n-1);let at=-1;
  el.style.setProperty("--back",back);
  el.insertAdjacentHTML("beforeend",'<div class="rolo-nav"><button type="button">Previous</button><button type="button">Next</button><span aria-live="polite"></span></div>');
  const [prev,next]=el.querySelectorAll(".rolo-nav button"),count=el.querySelector(".rolo-nav span");
  const set=i=>{
    i=(i+n)%n;if(i===at)return;
    cards.forEach((c,k)=>{const d=(k-i+n)%n;c.style.setProperty("--d",Math.min(d,back));c.className="rc"+(d?"":" on")+(d>back?" far":"")+(!d&&at>=0?" flip":"");c.querySelector(".rc-body").inert=!!d;c.querySelector("button").setAttribute("aria-current",!d)});
    at=i;count.textContent=(i+1)+" of "+n;
  };
  const go=i=>{set(i);if(pick)pick(at)};
  cards.forEach((c,k)=>c.querySelector("button").onclick=()=>k!==at&&go(k));
  prev.onclick=()=>go(at-1);next.onclick=()=>go(at+1);set(0);
  return{set};
}
document.querySelector(".menu").onclick=e=>{const o=document.getElementById("notch").classList.toggle("open");e.target.setAttribute("aria-expanded",o);e.target.textContent=o?"Close":"Menu"};
document.querySelectorAll(".site-footer .rolo").forEach(e=>rolo(e));
document.querySelectorAll(".tabs button").forEach((b,i,all)=>b.onclick=()=>{all.forEach(x=>x.setAttribute("aria-pressed",x===b));document.querySelectorAll(".site-footer .rolo").forEach((e,j)=>e.hidden=i!==j)});
async function copyText(b,text){const was=b.textContent;try{await navigator.clipboard.writeText(text);b.textContent="Copied"}catch{b.textContent="Couldn't copy"}setTimeout(()=>b.textContent=was,1500)}
document.addEventListener("click",e=>{const b=e.target.closest("[data-copy]");if(b)copyText(b,document.getElementById(b.dataset.copy).textContent)});
  </script>
  <!-- AIPages Live Analytics & Agent Telemetry Beacon -->
  <script>
    (function() {
      try {
        var vid = localStorage.getItem('aipages_vid');
        if (!vid) {
          vid = 'v_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
          localStorage.setItem('aipages_vid', vid);
        }
        var payload = {
          visitorId: vid,
          path: window.location.pathname || '/',
          referrer: document.referrer || null,
          screen: window.innerWidth + 'x' + window.innerHeight,
          timestamp: new Date().toISOString()
        };
        var bodyStr = JSON.stringify(payload);
        if (navigator.sendBeacon) {
          navigator.sendBeacon('/api/telemetry', new Blob([bodyStr], { type: 'application/json' }));
        } else {
          fetch('/api/telemetry', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyStr,
            keepalive: true
          }).catch(function() {});
        }
      } catch (e) {}
    })();
  </script>`;
}
