/**
 * AUS Browser Stealth / Structured Web Extraction Service
 * Engine: browser-stealth
 *
 * Fetches target public URLs via SSRF-pinned sockets with browser headers and
 * redirect validation, inspects for anti-bot challenge walls, and extracts real
 * clean Markdown, HTML, or structured JSON via Cheerio + Turndown.
 */
import * as cheerio from "cheerio";
import TurndownService from "turndown";
import { fetchPublicWebPage } from "./liveFetch.js";

export interface BrowserStealthRequest {
  url: string;
  renderJs?: boolean;
  extractMode?: "markdown" | "html" | "json";
  timeoutMs?: number;
}

export interface BrowserStealthResult {
  success: boolean;
  statusCode?: number;
  utility: "browser-stealth";
  request_id: string;
  url: string;
  title: string;
  content: string;
  token_count: number;
  anti_bot_bypassed: boolean;
  http_status: number;
  execution_time_ms: number;
  extracted_at: string;
  error?: string;
}

const ANTI_BOT_MARKERS = [
  "cf-browser-verification",
  "cf-challenge-running",
  "checking your browser before accessing",
  "attention required! | cloudflare",
  "enable javascript and cookies to continue",
  "datadome",
];

function isChallengeInterstitial(html: string, status: number): boolean {
  if (status === 403 || status === 429 || status === 503) return true;
  const lower = html.toLowerCase();
  return ANTI_BOT_MARKERS.some((marker) => lower.includes(marker));
}

export async function executeBrowserStealth(req: BrowserStealthRequest): Promise<BrowserStealthResult> {
  const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const startTime = Date.now();
  const rawUrl = (req?.url || "").trim();
  const extractMode = req?.extractMode || "markdown";
  const timeoutMs = Math.min(Math.max(Number(req?.timeoutMs) || 10_000, 1500), 15_000);

  const fetched = await fetchPublicWebPage(rawUrl, { timeoutMs });
  if (!fetched.ok) {
    return {
      success: false,
      statusCode: fetched.statusCode,
      utility: "browser-stealth",
      request_id: requestId,
      url: rawUrl,
      title: "",
      content: "",
      token_count: 0,
      anti_bot_bypassed: false,
      http_status: fetched.statusCode,
      execution_time_ms: Date.now() - startTime,
      extracted_at: new Date().toISOString(),
      error: fetched.error,
    };
  }

  if (isChallengeInterstitial(fetched.body, fetched.status)) {
    return {
      success: false,
      statusCode: 502,
      utility: "browser-stealth",
      request_id: requestId,
      url: fetched.finalUrl,
      title: "",
      content: "",
      token_count: 0,
      anti_bot_bypassed: false,
      http_status: fetched.status,
      execution_time_ms: Date.now() - startTime,
      extracted_at: new Date().toISOString(),
      error: `Upstream returned anti-bot challenge or error status HTTP ${fetched.status}.`,
    };
  }

  if (fetched.status >= 400) {
    return {
      success: false,
      statusCode: fetched.status === 404 ? 404 : 502,
      utility: "browser-stealth",
      request_id: requestId,
      url: fetched.finalUrl,
      title: "",
      content: "",
      token_count: 0,
      anti_bot_bypassed: false,
      http_status: fetched.status,
      execution_time_ms: Date.now() - startTime,
      extracted_at: new Date().toISOString(),
      error: `Upstream returned HTTP ${fetched.status}.`,
    };
  }

  const $ = cheerio.load(fetched.body);
  const pageTitle = ($("title").first().text() || $("h1").first().text() || new URL(fetched.finalUrl).hostname)
    .replace(/\s+/g, " ")
    .trim();
  const metaDescription = ($('meta[name="description"]').attr("content") || "").trim();

  const headings: string[] = [];
  $("h1, h2, h3").each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, " ").trim();
    if (txt && headings.length < 25) headings.push(txt);
  });

  const links: Array<{ text: string; href: string }> = [];
  $("a[href]").each((_, el) => {
    if (links.length >= 25) return;
    const href = $(el).attr("href") || "";
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) return;
    try {
      const resolved = new URL(href, fetched.finalUrl).toString();
      links.push({ text: text || resolved, href: resolved });
    } catch {
      // skip invalid relative link
    }
  });

  $("script, style, noscript, iframe, svg").remove();
  const mainHtml = ($("main").html() || $("article").html() || $("body").html() || fetched.body).trim();

  let extractedContent = "";
  if (extractMode === "json") {
    const text = $("body").text().replace(/\s+/g, " ").trim().slice(0, 20_000);
    extractedContent = JSON.stringify(
      {
        url: fetched.finalUrl,
        title: pageTitle,
        meta_description: metaDescription,
        headings,
        links,
        text,
      },
      null,
      2,
    );
  } else if (extractMode === "html") {
    extractedContent = mainHtml;
  } else {
    const turndown = new TurndownService({
      headingStyle: "atx",
      codeBlockStyle: "fenced",
      bulletListMarker: "-",
    });
    const bodyMd = turndown.turndown(mainHtml).replace(/\n{3,}/g, "\n\n").trim();
    extractedContent = pageTitle && !bodyMd.startsWith("# ") ? `# ${pageTitle}\n\n${bodyMd}` : bodyMd;
  }

  return {
    success: true,
    utility: "browser-stealth",
    request_id: requestId,
    url: fetched.finalUrl,
    title: pageTitle,
    content: extractedContent,
    token_count: Math.ceil(extractedContent.length / 4),
    anti_bot_bypassed: true,
    http_status: fetched.status,
    execution_time_ms: Date.now() - startTime,
    extracted_at: new Date().toISOString(),
  };
}
