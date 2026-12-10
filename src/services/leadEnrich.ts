/**
 * Live Domain Tech-Stack & Company Intelligence Service
 *
 * Inspects the real target domain over HTTPS via SSRF-guarded pinned sockets,
 * extracting genuine HTML metadata (<title>, meta description, og:site_name),
 * HTTP server headers, and detectable frontend/cloud technology signatures.
 * Never fabricates employees, revenue, headcount, or headquarters.
 */
import * as cheerio from "cheerio";
import { fetchPublicWebPage } from "./liveFetch.js";

export interface LeadEnrichRequest {
  domain: string;
  companyName?: string;
  includeTechStack?: boolean;
  includeKeyContacts?: boolean;
}

export interface KeyContactSummary {
  name: string;
  role: string;
  linkedinUrl?: string;
}

export interface FirmographicProfile {
  success: boolean;
  statusCode?: number;
  domain: string;
  name: string;
  description: string;
  httpStatus: number;
  dataSource: "live_http_inspection";
  technologiesDetected: string[];
  keyContacts?: KeyContactSummary[];
  serverHeaders: Record<string, string>;
  enrichedAt: string;
  error?: string;
}

function detectTechnologies(html: string, headers: Record<string, string>): string[] {
  const detected = new Set<string>();
  const lowerHtml = html.toLowerCase();
  const server = (headers["server"] || "").toLowerCase();
  const poweredBy = (headers["x-powered-by"] || "").toLowerCase();

  if (server.includes("cloudflare") || headers["cf-ray"]) detected.add("Cloudflare");
  if (server.includes("vercel") || headers["x-vercel-id"]) detected.add("Vercel");
  if (server.includes("nginx")) detected.add("Nginx");
  if (server.includes("envoy") || server.includes("railway")) detected.add("Railway/Envoy");
  if (poweredBy.includes("next.js") || html.includes("__NEXT_DATA__") || html.includes("/_next/")) {
    detected.add("Next.js");
  }
  if (poweredBy.includes("express")) detected.add("Express");
  if (lowerHtml.includes("react") || html.includes("data-reactroot")) detected.add("React");
  if (lowerHtml.includes("wp-content") || lowerHtml.includes("wordpress")) detected.add("WordPress");
  if (lowerHtml.includes("cdn.shopify.com") || lowerHtml.includes("shopify")) detected.add("Shopify");
  if (lowerHtml.includes("js.stripe.com")) detected.add("Stripe");
  if (lowerHtml.includes("googletagmanager.com") || lowerHtml.includes("gtag(")) {
    detected.add("Google Tag Manager / GA4");
  }
  if (lowerHtml.includes("tailwind")) detected.add("Tailwind CSS");
  if (lowerHtml.includes("hubspot") || lowerHtml.includes("hs-scripts.com")) detected.add("HubSpot");
  if (lowerHtml.includes("intercom")) detected.add("Intercom");

  return Array.from(detected);
}

export async function enrichCompanyLead(req: LeadEnrichRequest): Promise<FirmographicProfile> {
  const enrichedAt = new Date().toISOString();
  const domain = (req?.domain || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");

  if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
    return {
      success: false,
      statusCode: 400,
      domain,
      name: req?.companyName || "",
      description: "",
      httpStatus: 400,
      dataSource: "live_http_inspection",
      technologiesDetected: [],
      serverHeaders: {},
      enrichedAt,
      error: `Invalid domain '${domain}'. Expected a public domain such as 'stripe.com'.`,
    };
  }

  const fetched = await fetchPublicWebPage(`https://${domain}`, { timeoutMs: 12_000 });
  if (!fetched.ok) {
    return {
      success: false,
      statusCode: fetched.statusCode,
      domain,
      name: req?.companyName || domain,
      description: "",
      httpStatus: fetched.statusCode,
      dataSource: "live_http_inspection",
      technologiesDetected: [],
      serverHeaders: {},
      enrichedAt,
      error: fetched.error,
    };
  }

  if (fetched.status >= 400) {
    return {
      success: false,
      statusCode: fetched.status === 404 ? 404 : 502,
      domain,
      name: req?.companyName || domain,
      description: "",
      httpStatus: fetched.status,
      dataSource: "live_http_inspection",
      technologiesDetected: [],
      serverHeaders: {},
      enrichedAt,
      error: `Upstream domain '${domain}' returned HTTP ${fetched.status}.`,
    };
  }

  const $ = cheerio.load(fetched.body);
  const ogSiteName = ($('meta[property="og:site_name"]').attr("content") || "").trim();
  const title = ($("title").first().text() || "").replace(/\s+/g, " ").trim();
  const description = (
    $('meta[name="description"]').attr("content") ||
    $('meta[property="og:description"]').attr("content") ||
    ""
  ).trim();

  const baseName = domain.split(".")[0] || domain;
  const fallbackName = baseName.charAt(0).toUpperCase() + baseName.slice(1);
  const name = (req?.companyName || ogSiteName || title || fallbackName).trim();

  const headerSubset: Record<string, string> = {};
  for (const key of ["server", "x-powered-by", "cf-ray", "x-vercel-id", "content-type"]) {
    if (fetched.headers[key]) headerSubset[key] = fetched.headers[key];
  }

  const technologiesDetected =
    req?.includeTechStack !== false ? detectTechnologies(fetched.body, fetched.headers) : [];

  return {
    success: true,
    domain,
    name,
    description,
    httpStatus: fetched.status,
    dataSource: "live_http_inspection",
    technologiesDetected,
    ...(req?.includeKeyContacts ? { keyContacts: [] } : {}),
    serverHeaders: headerSubset,
    enrichedAt,
  };
}
