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
 * Shared CSS variables, typography, 21st.dev Navbar (#8948), and 21st.dev Minimal Footer (#7264) styles.
 */
export const SHARED_DESIGN_SYSTEM_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

  :root {
    /* Polisa Master Design System Tokens: Warm Obsidian & Amber Spectrum */
    --brand-black: #080705;
    --brand-charcoal: #0E0D0A;
    --brand-card: #14120C;
    --brand-surface: #1C1912;
    --brand-border: #262117;
    --brand-border-light: #3D3425;
    --brand-amber-500: #F59E0B;
    --brand-amber-600: #D97706;
    --brand-amber-400: #FBBF24;
    --brand-amber-300: #FCD34D;
    --brand-amber-200: #FDE68A;
    --brand-muted: #A8906B;
    --brand-subtle: #A8906B;

    /* Canvas & Structural Surfaces */
    --bg-canvas: #080705;
    --surface-base: #0E0D0A;
    --surface-raised: #14120C;
    --surface-overlay: #1C1912;
    --surface-terminal: #0A0907;

    /* Razor Borders */
    --border-subtle: #262117;
    --border-strong: #3D3425;
    --border-focus: #F59E0B;

    /* Semantic Compatibility & Theme Mappings */
    --bg: #080705;
    --bg-elevated: #0E0D0A;
    --card-bg: #14120C;
    --card-surface: #14120C;
    --border: #262117;
    --border-light: #3D3425;

    /* Text Crispness */
    --text: #F8FAFC;
    --text-muted: #A8906B;
    --text-dim: #A8906B;

    /* Brand & Status Accents */
    --primary: #F59E0B;
    --primary-bright: #FCD34D;
    --primary-hover: #D97706;
    --accent-cyan: #F59E0B;
    --healthy: #10B981;
    --healthy-bg: rgba(16, 185, 129, 0.12);
    --healthy-border: rgba(16, 185, 129, 0.35);
    --degraded: #F59E0B;
    --degraded-bg: rgba(245, 158, 11, 0.12);
    --degraded-border: rgba(245, 158, 11, 0.35);
    --failing: #EF4444;
    --failing-bg: rgba(239, 68, 68, 0.14);
    --failing-border: rgba(239, 68, 68, 0.38);
    --unchecked: #A8906B;
    --unchecked-bg: rgba(168, 144, 107, 0.1);
    --unchecked-border: rgba(168, 144, 107, 0.25);
    --code-bg: #0A0907;

    /* Sharpened Institutional Radii */
    --radius-xs: 4px;
    --radius-sm: 6px;
    --radius-md: 8px;
    --radius-lg: 12px;
    --radius: 8px;
  }

  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  html {
    scroll-behavior: smooth;
  }

  body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background-color: var(--bg);
    background-image: radial-gradient(circle at 82% 14%, rgba(217, 119, 6, 0.12) 0%, transparent 48%),
                      linear-gradient(to right, rgba(217, 119, 6, 0.035) 1px, transparent 1px),
                      linear-gradient(to bottom, rgba(217, 119, 6, 0.035) 1px, transparent 1px);
    background-size: 100% 100%, 32px 32px, 32px 32px;
    color: var(--text);
    line-height: 1.65;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    -webkit-font-smoothing: antialiased;
    position: relative;
  }

  /* High-Visibility Focus Indicators (WCAG AA & UI/UX Pro Max) */
  :focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 3px;
    border-radius: var(--radius-xs);
  }

  /* Full-site Glass Tiles WebGL Canvas */
  #site-glass-tiles-canvas {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    z-index: 0;
    pointer-events: none;
    opacity: 0.85;
  }

  /* Ensure all layout containers layer cleanly above the ambient glass background */
  nav.nav,
  main,
  footer.minimal-footer,
  .modal-backdrop {
    position: relative;
    z-index: 1;
  }

  h1, h2, h3, h4, .font-display {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-weight: 800;
    letter-spacing: -0.03em;
  }

  code, pre, .font-mono {
    font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  }

  a {
    color: var(--primary-bright);
    text-decoration: none;
    transition: color 0.18s ease, border-color 0.18s ease, background-color 0.18s ease;
    cursor: pointer;
  }

  a:hover {
    color: #FFFFFF;
  }

  button {
    font-family: inherit;
    cursor: pointer;
  }

  .container {
    width: 100%;
    max-width: 1240px;
    margin: 0 auto;
    padding: 0 24px;
  }

  /* 21st.dev #8948 Fixed SaaS Navigation Bar */
  .nav {
    position: sticky;
    top: 0;
    z-index: 60;
    background: rgba(6, 6, 8, 0.88);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  .nav-inner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    height: 76px;
    gap: 16px;
    flex-wrap: nowrap;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    text-decoration: none;
    color: #FFFFFF;
    flex-shrink: 0;
  }

  .brand:hover {
    text-decoration: none;
  }

  .brand-logo-box {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(245, 158, 11, 0.05) 100%);
    border: 1px solid rgba(245, 158, 11, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    box-shadow: 0 4px 14px rgba(245, 158, 11, 0.15);
  }

  .brand-wordmark {
    font-family: 'Space Grotesk', sans-serif;
    font-size: 1.35rem;
    font-weight: 700;
    letter-spacing: -0.03em;
    color: #FFFFFF;
    white-space: nowrap;
  }

  .brand-wordmark span {
    color: var(--primary);
  }

  .brand-badge {
    font-size: 1.08rem;
    background: rgba(245, 158, 11, 0.12);
    color: var(--primary-bright);
    border: 1px solid rgba(245, 158, 11, 0.3);
    padding: 4px 10px;
    border-radius: 999px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  .nav-links {
    display: flex;
    align-items: center;
    gap: 18px;
    font-size: 1.08rem;
    font-weight: 500;
    flex-wrap: nowrap;
    white-space: nowrap;
  }

  .nav-links a {
    color: #A1A1AA;
    text-decoration: none;
    padding: 6px 0;
    transition: color 0.18s ease;
  }

  .nav-links a:hover,
  .nav-links a.active {
    color: #FFFFFF;
    text-decoration: none;
  }

  .nav-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }

  .nav-submit-link {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 9px 15px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.03);
    color: #E4E4E7;
    font-size: 1.08rem;
    font-weight: 600;
    text-decoration: none;
    transition: all 0.18s ease;
    white-space: nowrap;
  }

  .nav-submit-link:hover {
    border-color: rgba(245, 158, 11, 0.45);
    color: #FFFFFF;
    background: rgba(245, 158, 11, 0.08);
    text-decoration: none;
  }

  .nav-mcp-btn {
    background: linear-gradient(135deg, #F59E0B 0%, #D97706 100%);
    color: #060608;
    border: 1px solid #FFD000;
    padding: 9px 16px;
    border-radius: 10px;
    font-size: 1.08rem;
    font-weight: 700;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    transition: all 0.18s ease;
    box-shadow: 0 4px 18px rgba(245, 158, 11, 0.25);
    white-space: nowrap;
  }

  .nav-mcp-btn:hover {
    background: #FFD000;
    color: #060608;
    box-shadow: 0 6px 22px rgba(245, 158, 11, 0.4);
  }

  /* 21st.dev #7264 Minimal Footer by efferd */
  .minimal-footer {
    margin-top: auto;
    position: relative;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    background: #050507;
  }

  .minimal-footer-frame {
    max-width: 1240px;
    margin: 0 auto;
    padding: 56px 28px 36px;
    border-left: 1px solid rgba(255, 255, 255, 0.06);
    border-right: 1px solid rgba(255, 255, 255, 0.06);
    background: radial-gradient(38% 80% at 25% 0%, rgba(245, 158, 11, 0.08), transparent);
  }

  .minimal-footer-grid {
    display: grid;
    grid-template-columns: 2.2fr 1fr 1fr 1fr;
    gap: 40px;
    padding-bottom: 40px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  }

  .minimal-footer-brand p {
    color: var(--text-muted);
    font-size: 1.08rem;
    max-width: 380px;
    margin-top: 14px;
    line-height: 1.65;
  }

  .minimal-footer-socials {
    display: flex;
    gap: 10px;
    margin-top: 20px;
  }

  .minimal-footer-social-btn {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.02);
    color: #D4D4D8;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: all 0.18s ease;
  }

  .minimal-footer-social-btn:hover {
    border-color: var(--primary);
    color: var(--primary-bright);
    background: rgba(245, 158, 11, 0.08);
  }

  .minimal-footer-col-title {
    display: block;
    font-size: 1.08rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #FFFFFF;
    margin-bottom: 14px;
  }

  .minimal-footer-links {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .minimal-footer-links a {
    color: var(--text-muted);
    font-size: 1.08rem;
    text-decoration: none;
    width: max-content;
    transition: color 0.18s ease;
  }

  .minimal-footer-links a:hover {
    color: var(--primary-bright);
    text-decoration: none;
  }

  .minimal-footer-bottom {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding-top: 24px;
    font-size: 1.08rem;
    color: var(--text-dim);
  }

  .minimal-footer-status {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: #D4D4D8;
    font-size: 1.08rem;
  }

  .minimal-footer-status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--healthy);
    box-shadow: 0 0 8px var(--healthy);
  }

  @media (max-width: 1140px) {
    .nav-links {
      gap: 14px;
      font-size: 1.08rem;
    }
    .nav-inner {
      gap: 12px;
    }
  }

  @media (max-width: 920px) {
    .minimal-footer-grid {
      grid-template-columns: 1fr 1fr;
    }
    .nav-inner {
      height: 68px;
      gap: 12px;
      overflow: hidden;
    }
    .nav-links {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
      padding-bottom: 2px;
    }
    .nav-links::-webkit-scrollbar {
      display: none;
    }
  }

  @media (max-width: 640px) {
    .nav-inner {
      height: 62px;
      padding: 0 14px;
      gap: 8px;
    }
    .brand-wordmark {
      font-size: 1.15rem;
    }
    .nav-submit-link span {
      display: none;
    }
    .nav-submit-link {
      padding: 8px 10px;
    }
    .nav-mcp-btn {
      padding: 7px 12px;
      font-size: 0.92rem;
    }
  }

  @media (max-width: 600px) {
    .minimal-footer-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    *, ::before, ::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }
`;

/**
 * Render the authentic Solar Icons layers brandmark with dual-tone depth.
 */
export function renderBrandLogoSvg(): string {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true" class="solar-icon">
    <path d="M16.2127 10.8085L19.0212 9.68508C21.0071 8.89073 22 8.49355 22 8C22 7.50645 21.0071 7.10927 19.0212 6.31492L16.2127 5.19153C14.2268 4.39718 13.2339 4 12 4C10.7661 4 9.77318 4.39718 7.7873 5.19153L4.97883 6.31492C2.99294 7.10927 2 7.50645 2 8C2 8.49355 2.99294 8.89073 4.97883 9.68508L7.7873 10.8085C9.77318 11.6028 10.7661 12 12 12C13.2339 12 14.2268 11.6028 16.2127 10.8085Z" stroke="#F59E0B" stroke-width="1.75" stroke-linecap="round" fill="rgba(245, 158, 11, 0.15)"/>
    <path d="M22 12C22 12 21.0071 12.8907 19.0212 13.6851L16.2127 14.8085C14.2268 15.6028 13.2339 16 12 16C10.7661 16 9.77318 15.6028 7.7873 14.8085L4.97883 13.6851C2.99294 12.8907 2 12 2 12" stroke="#FFD000" stroke-width="1.75" stroke-linecap="round"/>
    <path d="M22 16C22 16 21.0071 16.8907 19.0212 17.6851L16.2127 18.8085C14.2268 19.6028 13.2339 20 12 20C10.7661 20 9.77318 19.6028 7.7873 18.8085L4.97883 17.6851C2.99294 16.8907 2 16 2 16" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;
}

/**
 * Render the 21st.dev #8948 Fixed SaaS Navigation Bar with Solar Icons.
 * Preserves exact `<a href="/capabilities">Capabilities</a>` for test suite compatibility.
 */
export function renderSharedNavbar(activeRoute: "directory" | "capabilities" | "submit" | "legal" | "tool" | "playground" | "bounties" | "dashboard" = "directory", showMcpButton: boolean = true): string {
  return `
  <nav class="nav" aria-label="Primary Navigation">
    <div class="container nav-inner">
      <a href="/" class="brand">
        <span class="brand-logo-box">
          ${renderBrandLogoSvg()}
        </span>
        <span class="brand-wordmark">AI<span>Pages</span></span>
      </a>
      <div class="nav-links">
        <a href="/tool"${activeRoute === "directory" ? ' class="active"' : ""}>Directory</a>
        <a href="/playground"${activeRoute === "playground" ? ' class="active"' : ""}>Playground</a>
        <a href="/bounties"${activeRoute === "bounties" ? ' class="active"' : ""}>Bounties</a>
        <a href="/capabilities"${activeRoute === "capabilities" ? ' class="active"' : ""}>Capabilities</a>
        <a href="/dashboard"${activeRoute === "dashboard" ? ' class="active"' : ""}>Dashboard</a>
        <a href="/#trust-model">Trust Model</a>
        <a href="/submit"${activeRoute === "submit" ? ' class="active"' : ""}>For Builders</a>
        <a href="/privacy"${activeRoute === "legal" ? ' class="active"' : ""}>Privacy &amp; Refunds</a>
      </div>
      <div class="nav-actions">
        <a href="/submit" class="nav-submit-link"${activeRoute === "submit" ? ' style="border-color: var(--primary); color: #fff;"' : ""}>
          <!-- Solar Icons: add-circle (linear) -->
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <circle cx="12" cy="12" r="10" stroke-linecap="round"/>
            <path d="M15 12L12 12M12 12L9 12M12 12L12 9M12 12L12 15" stroke-linecap="round"/>
          </svg>
          <span>List a tool ↗</span>
        </a>
        ${
          showMcpButton
            ? `<button type="button" class="nav-mcp-btn" onclick="typeof openMcpModal === 'function' ? openMcpModal() : window.location.href='/#agent-human-section'">
                <!-- Solar Icons: cpu-bolt (linear) -->
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                  <path d="M10 17H14C15.4142 17 16.1213 17 16.5607 16.5607C17 16.1213 17 15.4142 17 14V10C17 8.58579 17 7.87868 16.5607 7.43934C16.1213 7 15.4142 7 14 7H10C8.58579 7 7.87868 7 7.43934 7.43934C7 7.87868 7 8.58579 7 10V14C7 15.4142 7 16.1213 7.43934 16.5607C7.87868 17 8.58579 17 10 17Z" stroke-linecap="round"/>
                  <path d="M12.4286 10L11 12H13L11.5714 14" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M12 20C8.22876 20 6.34315 20 5.17157 18.8284C4 17.6569 4 15.7712 4 12C4 8.22876 4 6.34315 5.17157 5.17157C6.34315 4 8.22876 4 12 4C15.7712 4 17.6569 4 18.8284 5.17157C20 6.34315 20 8.22876 20 12C20 15.7712 20 17.6569 18.8284 18.8284C17.6569 20 15.7712 20 12 20Z" stroke-linecap="round"/>
                </svg>
                <span>Connect Agent</span>
              </button>`
            : `<a href="/tool" class="nav-mcp-btn">Explore Tools</a>`
        }
      </div>
    </div>
  </nav>`;
}

/**
 * Render the 21st.dev #7264 Minimal Footer component by efferd.
 */
export function renderSharedFooter(): string {
  const year = new Date().getFullYear();
  return `
  <footer class="minimal-footer">
    <div class="minimal-footer-frame">
      <div class="minimal-footer-grid">
        <div class="minimal-footer-brand">
          <a href="/" class="brand">
            <span class="brand-logo-box">
              ${renderBrandLogoSvg()}
            </span>
            <span class="brand-wordmark">AI<span>Pages</span></span>
          </a>
          <p>
            The API marketplace and cross-protocol discovery registry built for autonomous AI agents and human developers. Instant USDT micro-payments on Base Mainnet via HTTP 402.
          </p>
          <div class="minimal-footer-socials">
            <a href="https://github.com/2xcel-dev/AIPages" target="_blank" rel="noopener" class="minimal-footer-social-btn" aria-label="GitHub Repository">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg>
            </a>
            <a href="/llms.txt" class="minimal-footer-social-btn" aria-label="LLM Discovery Manifest">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            </a>
            <a href="/api/openapi.json" class="minimal-footer-social-btn" aria-label="OpenAPI 3.1 Specification">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
            </a>
          </div>
        </div>

        <div>
          <span class="minimal-footer-col-title">Directory</span>
          <div class="minimal-footer-links">
            <a href="/tool">All 50 Agent Tools</a>
            <a href="/bounties">Agent Bounties</a>
            <a href="/capabilities">Capabilities Index</a>
            <a href="/#flow-showcase">8 Core AUS Utilities</a>
            <a href="/submit">Submit a Tool (Free)</a>
          </div>
        </div>

        <div>
          <span class="minimal-footer-col-title">Agent &amp; Machine Feeds</span>
          <div class="minimal-footer-links">
            <a href="/llms.txt">llms.txt Manifest</a>
            <a href="/llms-full.txt">llms-full.txt Catalog</a>
            <a href="/mcp.json">MCP Server Manifest</a>
            <a href="/mcp-actions.json">WebMCP Actions Spec</a>
            <a href="/agent-permissions.json">Agent Permissions</a>
            <a href="/api/tools">JSON Tools API</a>
            <a href="/api/feed.json">Syndication JSON Feed</a>
            <a href="/api/openapi.json">OpenAPI 3.1 Spec</a>
            <a href="/sitemap.xml">XML Sitemap</a>
          </div>
        </div>

        <div>
          <span class="minimal-footer-col-title">Policies &amp; Governance</span>
          <div class="minimal-footer-links">
            <a href="/privacy">Privacy Policy</a>
            <a href="/refund-policy">USDT Refund Policy</a>
            <a href="/terms">Terms of Service</a>
            <a href="/health">Gateway Health Status</a>
          </div>
        </div>
      </div>

      <div class="minimal-footer-bottom">
        <div>&copy; ${escapeHtml(String(year))} AIPages.tech (2xcel). All rights reserved. Base Mainnet (Chain ID 8453).</div>
        <div class="minimal-footer-status">
          <span class="minimal-footer-status-dot"></span>
          <span>HTTP 402 USDT Settlement Gateway Online</span>
        </div>
      </div>
    </div>
  </footer>
  <canvas id="site-glass-tiles-canvas" aria-hidden="true"></canvas>
  <script>
    (function initSiteGlassTiles() {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      var cv = document.getElementById('site-glass-tiles-canvas');
      if (!cv) return;
      var gl = cv.getContext('webgl', { antialias: false, alpha: true });
      if (!gl) return;

      var VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }';
      var FRAG = 'precision highp float;\n' +
        'uniform vec2 uRes; uniform float uTime; uniform float uCols; uniform vec2 uMouse; uniform float uLamp;\n' +
        'uniform vec3 uGlow; uniform vec3 uDeep; uniform vec3 uGround;\n' +
        'float light(vec2 p){\n' +
        '  float t = uTime;\n' +
        '  float v = 0.0;\n' +
        '  for (int i = 0; i < 3; i++){\n' +
        '    float fi = float(i);\n' +
        '    float y = 0.5 + 0.32 * sin(p.x * (0.9 + fi * 0.35) + t * (0.21 + fi * 0.07) + fi * 2.1) + 0.12 * sin(p.x * 2.7 - t * 0.3 + fi);\n' +
        '    v += exp(-pow((p.y - y) / 0.02, 2.0)) * (1.0 - fi * 0.18);\n' +
        '  }\n' +
        '  for (int i = 0; i < 3; i++){\n' +
        '    float fi = float(i);\n' +
        '    vec2 c = vec2(0.5 * uRes.x / uRes.y + 0.6 * sin(t * 0.13 + fi * 2.4), 0.5 + 0.35 * cos(t * 0.11 + fi * 1.7));\n' +
        '    v += exp(-dot(p - c, p - c) / 0.05) * 0.35;\n' +
        '  }\n' +
        '  vec2 m = uMouse / uRes.y;\n' +
        '  v += exp(-dot(p - m, p - m) / 0.012) * 1.2 * uLamp;\n' +
        '  return v;\n' +
        '}\n' +
        'void main(){\n' +
        '  vec2 p = gl_FragCoord.xy / uRes.y;\n' +
        '  float aspect = uRes.x / uRes.y;\n' +
        '  float size = aspect / uCols;\n' +
        '  vec2 id = floor(p / size);\n' +
        '  vec2 q = (fract(p / size) - 0.5) * 2.0;\n' +
        '  vec2 aq = abs(q);\n' +
        '  float sq = pow(pow(aq.x, 9.0) + pow(aq.y, 9.0), 1.0 / 9.0);\n' +
        '  float d = sq - 0.955;\n' +
        '  if (d > 0.0) { gl_FragColor = vec4(uGround * 0.6, 1.0); return; }\n' +
        '  float edge = clamp(1.0 + d / 0.55, 0.0, 1.0);\n' +
        '  vec2 g = normalize(sign(q) * pow(aq + 1e-4, vec2(8.0)));\n' +
        '  float bend = pow(edge, 2.2);\n' +
        '  vec2 centre = (id + 0.5) * size;\n' +
        '  vec2 look = centre + q * size * 0.5 * (1.0 - 0.55 * bend) - g * bend * size * 0.9;\n' +
        '  float L = light(look);\n' +
        '  float face = light(centre + q * size * 0.32) * 0.3;\n' +
        '  float rim = L * pow(edge, 1.5) * 3.2;\n' +
        '  float fres = pow(edge, 8.0) * 0.08;\n' +
        '  vec3 col = uGround + uDeep * (face + 0.04) + uGlow * (rim + face * 0.6) + vec3(1.0) * pow(max(rim - 1.2, 0.0), 2.0) * 0.35 + fres;\n' +
        '  col *= 0.85 + 0.15 * (0.5 + 0.5 * q.y);\n' +
        '  gl_FragColor = vec4(col, 1.0);\n' +
        '}';

      function compile(type, src) {
        var sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return sh;
      }
      var pr = gl.createProgram();
      gl.attachShader(pr, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
      gl.useProgram(pr);

      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      var uRes = gl.getUniformLocation(pr, 'uRes');
      var uTime = gl.getUniformLocation(pr, 'uTime');
      var uCols = gl.getUniformLocation(pr, 'uCols');
      var uMouse = gl.getUniformLocation(pr, 'uMouse');
      var uLamp = gl.getUniformLocation(pr, 'uLamp');

      // Canonical AIPages Cyber Yellow / Amber Depth Palette
      gl.uniform3f(gl.getUniformLocation(pr, 'uGlow'), 1.0, 0.815, 0.0);   // #FFD000 Cyber Yellow
      gl.uniform3f(gl.getUniformLocation(pr, 'uDeep'), 0.85, 0.466, 0.02);  // #D97706 Deep Amber
      gl.uniform3f(gl.getUniformLocation(pr, 'uGround'), 0.015, 0.02, 0.028); // #040507 Deep Void

      var m = { x: 0, y: 0, tx: 0, ty: 0, l: 0, tl: 0 };
      var t = 12;
      var last = 0;

      function resize() {
        var scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.75;
        cv.width = Math.max(1, Math.round(window.innerWidth * scale));
        cv.height = Math.max(1, Math.round(window.innerHeight * scale));
        gl.viewport(0, 0, cv.width, cv.height);
        gl.uniform2f(uRes, cv.width, cv.height);
        var cols = window.innerWidth < 768 ? 6.0 : 12.0;
        gl.uniform1f(uCols, cols);
      }
      window.addEventListener('resize', resize);
      resize();

      function onMove(e) {
        m.tx = (e.clientX / window.innerWidth) * cv.width;
        m.ty = (1 - (e.clientY / window.innerHeight)) * cv.height;
        if (!m.l) { m.x = m.tx; m.y = m.ty; }
        m.tl = 1;
      }
      function onLeave() { m.tl = 0; }
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerleave', onLeave);

      function render(now) {
        if (!document.hidden) {
          var dt = last ? Math.min(0.08, (now - last) / 1000) : 0.016;
          last = now;
          t += dt * 0.7;
          m.x += (m.tx - m.x) * 0.12;
          m.y += (m.ty - m.y) * 0.12;
          m.l += (m.tl - m.l) * 0.06;

          gl.uniform1f(uTime, t);
          gl.uniform2f(uMouse, m.x, m.y);
          gl.uniform1f(uLamp, m.l);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        requestAnimationFrame(render);
      }
      requestAnimationFrame(render);
    })();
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
