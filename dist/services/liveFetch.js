/**
 * SSRF-Safe Live HTTP Fetcher for First-Party Web Services
 *
 * Uses `guardTargetUrl` + `pinnedRequest` so every DNS lookup and every HTTP
 * redirect hop is validated against private/reserved IPv4 and IPv6 ranges and
 * pinned at the TCP socket level (preventing DNS-rebinding and redirect SSRF).
 */
import { guardTargetUrl, pinnedRequest } from "../egress-guard.js";
const USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
];
export async function fetchPublicWebPage(rawUrl, opts = {}) {
    const trimmed = (rawUrl || "").trim();
    if (!trimmed) {
        return { ok: false, statusCode: 400, error: "Missing required 'url' parameter." };
    }
    let currentUrl;
    try {
        currentUrl = new URL(trimmed);
    }
    catch {
        return { ok: false, statusCode: 400, error: `Invalid URL format: '${trimmed}'.` };
    }
    if (currentUrl.protocol !== "http:" && currentUrl.protocol !== "https:") {
        return {
            ok: false,
            statusCode: 400,
            error: `Invalid protocol: '${currentUrl.protocol}'. Only HTTP and HTTPS are permitted.`,
        };
    }
    const maxRedirects = opts.maxRedirects ?? 3;
    const maxBytes = opts.maxBytes ?? 2 * 1024 * 1024;
    const timeoutMs = opts.timeoutMs ?? 12_000;
    const ua = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
    for (let hop = 0; hop <= maxRedirects; hop++) {
        const decision = await guardTargetUrl(currentUrl.toString());
        if (!decision.ok || !decision.target) {
            return {
                ok: false,
                statusCode: 403,
                error: `SSRF blocked by egress guard: ${decision.reason || "blocked"}`,
            };
        }
        let response;
        try {
            response = await pinnedRequest(decision.target, {
                method: "GET",
                maxResponseBytes: maxBytes,
                timeoutMs,
                headers: {
                    "user-agent": ua,
                    accept: "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.7",
                    "accept-language": "en-US,en;q=0.9",
                    "accept-encoding": "identity",
                    "cache-control": "no-cache",
                    ...opts.headers,
                },
            });
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            return {
                ok: false,
                statusCode: 502,
                error: `Upstream fetch failed: ${message}`,
            };
        }
        if ([301, 302, 303, 307, 308].includes(response.status)) {
            const location = response.headers.get("location");
            if (!location) {
                return {
                    ok: false,
                    statusCode: 502,
                    error: `Upstream returned redirect ${response.status} without Location header.`,
                };
            }
            if (hop === maxRedirects) {
                return {
                    ok: false,
                    statusCode: 502,
                    error: `Too many redirects (exceeded ${maxRedirects}).`,
                };
            }
            try {
                currentUrl = new URL(location, currentUrl);
            }
            catch {
                return {
                    ok: false,
                    statusCode: 502,
                    error: `Invalid redirect Location header: '${location}'.`,
                };
            }
            continue;
        }
        const headersRecord = {};
        response.headers.forEach((value, key) => {
            headersRecord[key.toLowerCase()] = value;
        });
        const body = await response.text();
        return {
            ok: true,
            finalUrl: currentUrl.toString(),
            status: response.status,
            contentType: headersRecord["content-type"] || "text/html",
            headers: headersRecord,
            body,
        };
    }
    return { ok: false, statusCode: 502, error: "Unexpected redirect loop termination." };
}
//# sourceMappingURL=liveFetch.js.map