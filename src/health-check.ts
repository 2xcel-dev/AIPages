/**
 * Health probes. Every request goes through the egress guard, so a listing can
 * never make us call a private address, not even through a redirect.
 */
import { guardTargetUrl, pinnedRequest } from "./egress-guard.js";
import { generateSamplePayload } from "./views/toolPage.js";
import type { HealthStatus, Tool } from "./types.js";

export interface ProbeResult {
  /** "unknown" means we could not tell, so nothing may be claimed about the tool. */
  healthStatus: HealthStatus;
  statusCode?: number;
  latencyMs: number;
  failureReason: string | null;
}

const HEADERS = { Accept: "*/*", "User-Agent": "AIPages-HealthWorker/1.0 (+https://aipages.tech)" };
const MAX_REDIRECTS = 3;
const MAX_PROBE_BYTES = 256 * 1024;

/** Keeps secrets out of stored failure reasons. */
export function sanitizeFailureReason(rawMessage: string): string {
  if (!rawMessage) return "Unknown probe failure";
  let sanitized = rawMessage
    .replace(/[?&][^ \r\n\t"'>]+/g, "")
    .replace(/[a-fA-F0-9]{32,}/g, "[REDACTED]")
    .replace(/ey[A-Za-z0-9_-]{10,}\.[A-Za-z0-9._-]+/g, "[REDACTED_TOKEN]");
  if (sanitized.length > 80) sanitized = sanitized.slice(0, 77) + "...";
  return sanitized.trim();
}

function describeError(err: any, timeoutMs: number): string {
  if (err?.name === "AbortError" || err?.name === "TimeoutError" || /timed out/.test(err?.message ?? "")) {
    return `Request timed out after ${timeoutMs}ms`;
  }
  if (err?.code === "ECONNREFUSED") return "Connection refused (ECONNREFUSED)";
  if (err?.code === "ECONNRESET") return "Connection reset by peer (ECONNRESET)";
  if (err?.code?.includes?.("CERT") || err?.message?.toLowerCase().includes("certificate")) {
    return "TLS/SSL certificate validation failed";
  }
  return sanitizeFailureReason(err?.message ?? "Network error");
}

/** Is anything answering at this address? Used for tools we do not run ourselves. */
export async function probeEndpoint(endpointUrl: string, timeoutMs = 5000): Promise<ProbeResult> {
  const start = performance.now();
  const done = (healthStatus: HealthStatus, failureReason: string | null, statusCode?: number): ProbeResult => ({
    healthStatus,
    statusCode,
    failureReason,
    latencyMs: Math.round(performance.now() - start),
  });

  const request = async (method: "HEAD" | "GET"): Promise<Response | { blocked: ProbeResult }> => {
    let url = endpointUrl;
    for (let hop = 0; ; hop++) {
      const decision = await guardTargetUrl(url);
      if (!decision.ok || !decision.target) {
        const reason = decision.reason ?? "blocked";
        return {
          blocked: reason.startsWith("could not resolve")
            ? done("inactive", "DNS resolution failed (ENOTFOUND)")
            : done("unknown", "Not checked: address not allowed"),
        };
      }
      const res = await pinnedRequest(decision.target, {
        method,
        headers: HEADERS,
        maxResponseBytes: 0,
        timeoutMs,
        discardBody: true,
      });
      const location = res.headers.get("location");
      if (res.status < 300 || res.status > 399 || !location || hop === MAX_REDIRECTS) return res;
      url = new URL(location, url).toString();
    }
  };

  try {
    // Many servers do not support HEAD, so any failure gets a second try with GET.
    let res = await request("HEAD").catch(() => null);
    if (!res || (res instanceof Response && res.status >= 400)) res = await request("GET");
    if (!(res instanceof Response)) return res.blocked;

    if (res.status >= 500) return done("inactive", `HTTP ${res.status}`, res.status);
    // The server is up, but this does not show that the tool itself exists.
    if (res.status === 404 || res.status === 410) {
      return done("unknown", `HTTP ${res.status}: server is up, tool not confirmed`, res.status);
    }
    return done("active", null, res.status);
  } catch (err) {
    return done("inactive", describeError(err, timeoutMs));
  }
}

/**
 * Checks one of our own tools the way an agent would use it. Free tools must return a result.
 * Paid tools must ask for the listed price: that costs nothing, and does not prove the paid result.
 */
export async function probeFirstPartyTool(tool: Tool, timeoutMs = 15_000): Promise<ProbeResult> {
  const start = performance.now();
  const done = (failureReason: string | null, statusCode?: number): ProbeResult => ({
    healthStatus: failureReason ? "inactive" : "active",
    statusCode,
    failureReason,
    latencyMs: Math.round(performance.now() - start),
  });

  try {
    const decision = await guardTargetUrl(tool.endpointUrl ?? "");
    if (!decision.ok || !decision.target) return done(sanitizeFailureReason(decision.reason ?? "blocked"));
    const res = await pinnedRequest(decision.target, {
      method: "POST",
      headers: { ...HEADERS, "Content-Type": "application/json", "X-Agent-ID": "aipages-health" },
      body: new TextEncoder().encode(JSON.stringify(generateSamplePayload(tool.schema))),
      maxResponseBytes: MAX_PROBE_BYTES,
      timeoutMs,
    });
    if (tool.pricing?.model === "free") {
      return done(res.status === 200 ? null : `Expected a result, got HTTP ${res.status}`, res.status);
    }
    if (res.status !== 402) return done(`Expected a payment request, got HTTP ${res.status}`, res.status);
    const asked = ((await res.json()) as any)?.accepts?.[0]?.amount;
    const listed = String(Math.round((tool.pricing?.costPerCall ?? 0) * 1_000_000));
    return done(asked === listed ? null : `Asks for ${asked} but the listed price is ${listed}`, res.status);
  } catch (err) {
    return done(describeError(err, timeoutMs));
  }
}
