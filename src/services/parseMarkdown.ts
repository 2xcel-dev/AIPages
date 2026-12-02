/**
 * AUS Parse Markdown Web Extraction Service
 *
 * Fetches target public web URLs via SSRF-guarded pinned sockets, strips DOM
 * bloat/scripts/ads/navigation via Cheerio, and converts HTML to clean
 * token-optimized Markdown via Turndown. Never returns canned placeholder text.
 */
import * as cheerio from "cheerio";
import TurndownService from "turndown";
import { fetchPublicWebPage } from "./liveFetch.js";

export interface ParseMarkdownRequest {
  url: string;
  stripAds?: boolean;
  extractImages?: boolean;
}

export interface ParseMarkdownResult {
  success: boolean;
  statusCode?: number;
  utility: "parse-markdown";
  url: string;
  title: string;
  markdown: string;
  tokenCount: number;
  httpStatus?: number;
  extractedAt: string;
  error?: string;
}

const NOISE_SELECTORS =
  'script, style, noscript, iframe, svg, canvas, nav, footer, header, aside, [role="navigation"], [role="banner"], [role="complementary"], .cookie-banner, #cookie-banner, .ad, .ads, .advertisement';

export async function parseUrlToMarkdown(req: ParseMarkdownRequest): Promise<ParseMarkdownResult> {
  const url = (req?.url || "").trim();
  const extractedAt = new Date().toISOString();

  const fetched = await fetchPublicWebPage(url, { timeoutMs: 12_000 });
  if (!fetched.ok) {
    return {
      success: false,
      statusCode: fetched.statusCode,
      utility: "parse-markdown",
      url,
      title: "",
      markdown: "",
      tokenCount: 0,
      extractedAt,
      error: fetched.error,
    };
  }

  if (fetched.status >= 400) {
    return {
      success: false,
      statusCode: fetched.status === 404 ? 404 : 502,
      utility: "parse-markdown",
      url: fetched.finalUrl,
      title: "",
      markdown: "",
      tokenCount: 0,
      httpStatus: fetched.status,
      extractedAt,
      error: `Upstream returned HTTP ${fetched.status}.`,
    };
  }

  const ct = fetched.contentType.toLowerCase();
  if (ct.includes("text/plain") || ct.includes("text/markdown")) {
    const markdown = fetched.body.trim();
    const firstHeading = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() || new URL(fetched.finalUrl).hostname;
    return {
      success: true,
      utility: "parse-markdown",
      url: fetched.finalUrl,
      title: firstHeading,
      markdown,
      tokenCount: Math.ceil(markdown.length / 4),
      httpStatus: fetched.status,
      extractedAt,
    };
  }

  const $ = cheerio.load(fetched.body);
  const title = ($("title").first().text() || $("h1").first().text() || new URL(fetched.finalUrl).hostname)
    .replace(/\s+/g, " ")
    .trim();

  if (req?.stripAds !== false) {
    $(NOISE_SELECTORS).remove();
  } else {
    $("script, style, noscript").remove();
  }

  if (req?.extractImages === false) {
    $("img, picture").remove();
  }

  const rootHtml =
    $("main").html() ||
    $("article").html() ||
    $("body").html() ||
    fetched.body;

  const turndown = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
  });

  let markdown = turndown.turndown(rootHtml).replace(/\n{3,}/g, "\n\n").trim();
  if (title && !markdown.startsWith("# ")) {
    markdown = `# ${title}\n\n${markdown}`.trim();
  }

  return {
    success: true,
    utility: "parse-markdown",
    url: fetched.finalUrl,
    title,
    markdown,
    tokenCount: Math.ceil(markdown.length / 4),
    httpStatus: fetched.status,
    extractedAt,
  };
}
