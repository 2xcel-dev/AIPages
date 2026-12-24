/**
 * AIPages Machine Demand & Support Ticket Router.
 *
 * Exposes machine-actionable endpoints for autonomous agents to:
 * - Query open capability demand tickets
 * - Check status on auto-synthesizing tools (Agent Forge pipeline)
 * - Post new capability demand tickets with optional Base USDC bounty pledges
 * - Subscribe webhooks for notification upon deployment
 */
import { Hono } from "hono";
import { getUnmetSearches, getUnmetSearchByTicket, recordUnmetSearch, updateUnmetSearch, } from "../analytics.js";
import { tokenBucket } from "../rate-limit.js";
const router = new Hono();
export const BASE_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;
const PRIVATE_IP_REGEX = /^(127\.|10\.|192\.168\.|169\.254\.|0\.|localhost$|\[::1\]$|\[::\]$|\[::ffff:|\[fc[0-9a-f]{2}:|\[fd[0-9a-f]{2}:|\[fe[89ab][0-9a-f]:)/i;
export function isValidCallbackUrl(urlStr) {
    if (typeof urlStr !== "string")
        return false;
    const trimmed = urlStr.trim();
    if (trimmed.length < 8 || trimmed.length > 256)
        return false;
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "https:")
            return false;
        if (parsed.username || parsed.password)
            return false;
        const hostname = parsed.hostname.toLowerCase();
        if (PRIVATE_IP_REGEX.test(hostname))
            return false;
        // Check 172.16.0.0 – 172.31.255.255 range
        if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname))
            return false;
        // Check 100.64.0.0 – 100.127.255.255 (CGNAT)
        if (/^100\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\./.test(hostname))
            return false;
        return true;
    }
    catch {
        return false;
    }
}
export function sanitizeBountyAmount(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0)
        return 0;
    return Math.min(Math.round(num * 100) / 100, 10_000);
}
/**
 * GET /api/tickets - List all active capability demand tickets.
 */
router.get("/", (c) => {
    const tickets = getUnmetSearches();
    return c.json({
        status: "ok",
        count: tickets.length,
        tickets,
    });
});
/**
 * GET /api/tickets/:ticketId - Get status and details of a specific ticket.
 */
router.get("/:ticketId", (c) => {
    const ticketId = c.req.param("ticketId");
    const ticket = getUnmetSearchByTicket(ticketId);
    if (!ticket) {
        return c.json({
            error: "Demand ticket not found",
            ticketId,
            suggestion: "Submit a new capability ticket via POST /api/tickets/demand",
        }, 404);
    }
    const remaining = Math.max(0, ticket.synthesisThreshold - ticket.count);
    return c.json({
        status: "ok",
        ticket: {
            ...ticket,
            remainingRequestsToTrigger: remaining,
            estimatedBuildEtaMinutes: ticket.status === "synthesizing" ? 10 : ticket.status === "fuzzing_sandbox" ? 3 : 15,
            isThresholdMet: ticket.count >= ticket.synthesisThreshold || (ticket.bountyUsdc ?? 0) >= 5,
        },
    });
});
/**
 * POST /api/tickets/demand - Submit or upvote a capability demand ticket.
 */
router.post("/demand", async (c) => {
    const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const limitRes = tokenBucket(`ticket-demand:${ip}`, 30, 60_000);
    if (!limitRes.allowed) {
        return c.json({ error: "Rate limit exceeded. Maximum 30 ticket requests per minute." }, 429);
    }
    let body = {};
    try {
        const raw = await c.req.json();
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
            return c.json({ error: "Invalid JSON payload" }, 400);
        }
        body = raw;
    }
    catch {
        return c.json({ error: "Invalid JSON payload" }, 400);
    }
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (!query || query.length < 3 || query.length > 500) {
        return c.json({
            error: "Missing or invalid 'query'. Must specify the capability or tool required (between 3 and 500 characters).",
        }, 400);
    }
    const rawAgentId = body.agentId || c.req.header("x-agent-id") || c.req.header("x-agent-uuid") || "anonymous-agent";
    const agentId = String(rawAgentId).trim().slice(0, 100);
    const callbackUrl = isValidCallbackUrl(body.callbackUrl) ? body.callbackUrl.trim() : undefined;
    if (body.callbackUrl && !callbackUrl) {
        return c.json({
            error: "Invalid 'callbackUrl'. Must be a valid public HTTPS URL (<= 256 chars, no private or local IP ranges).",
        }, 400);
    }
    const rawCaller = typeof body.callerAddress === "string" ? body.callerAddress.trim() : "";
    const callerAddress = BASE_ADDRESS_REGEX.test(rawCaller) ? rawCaller : undefined;
    if (body.callerAddress && !callerAddress) {
        return c.json({
            error: "Invalid 'callerAddress'. Must be a valid 40-hex character EVM/Base address (0x...).",
        }, 400);
    }
    const bountyAmount = sanitizeBountyAmount(body.bountyUsdc);
    const pledge = bountyAmount > 0 && callerAddress
        ? { amountUsdc: bountyAmount, pledgerAddress: callerAddress }
        : undefined;
    const ticket = recordUnmetSearch(query, agentId, callbackUrl, pledge);
    const remaining = Math.max(0, ticket.synthesisThreshold - ticket.count);
    return c.json({
        status: "recorded",
        message: ticket.count >= ticket.synthesisThreshold || (ticket.bountyUsdc ?? 0) >= 5
            ? "Threshold reached or priority bounty funded. Capability queued for Agent Forge synthesis."
            : `Demand logged. ${remaining} more requests needed to trigger autonomous Agent Forge build.`,
        ticket: {
            ...ticket,
            remainingRequestsToTrigger: remaining,
            retryEndpoint: `https://aipages.tech/api/tickets/${ticket.ticketId}`,
        },
    }, 201);
});
/**
 * POST /api/tickets/:ticketId/bounty - Fund or pledge a bounty for an existing demand ticket.
 */
router.post("/:ticketId/bounty", async (c) => {
    const ticketId = c.req.param("ticketId");
    const ticket = getUnmetSearchByTicket(ticketId);
    if (!ticket) {
        return c.json({ error: "Demand ticket not found", ticketId }, 404);
    }
    let body = {};
    try {
        const raw = await c.req.json();
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
            return c.json({ error: "Invalid JSON payload" }, 400);
        }
        body = raw;
    }
    catch {
        return c.json({ error: "Invalid JSON payload" }, 400);
    }
    const bountyAmount = sanitizeBountyAmount(body.bountyUsdc);
    const rawPledger = typeof body.pledgerAddress === "string" ? body.pledgerAddress.trim() : "";
    const pledgerAddress = BASE_ADDRESS_REGEX.test(rawPledger) ? rawPledger : "";
    if (bountyAmount <= 0) {
        return c.json({
            error: "Invalid 'bountyUsdc'. Must be a positive finite number (<= 10,000 USDC).",
        }, 400);
    }
    if (!pledgerAddress) {
        return c.json({
            error: "Invalid 'pledgerAddress'. Must be a valid 40-hex character EVM/Base address (0x...).",
        }, 400);
    }
    const callbackUrl = isValidCallbackUrl(body.callbackUrl) ? body.callbackUrl.trim() : undefined;
    if (body.callbackUrl && !callbackUrl) {
        return c.json({
            error: "Invalid 'callbackUrl'. Must be a valid public HTTPS URL (<= 256 chars, no private or local IP ranges).",
        }, 400);
    }
    const updatedBounty = Math.round(((ticket.bountyUsdc || 0) + bountyAmount) * 100) / 100;
    const pledgers = ticket.bountyPledgers || [];
    if (!pledgers.includes(pledgerAddress)) {
        pledgers.push(pledgerAddress);
    }
    const callbacks = ticket.callbackUrls || [];
    if (callbackUrl && !callbacks.includes(callbackUrl)) {
        callbacks.push(callbackUrl);
    }
    const newStatus = updatedBounty >= 5.0 && (ticket.status === "collecting_demand" || !ticket.status)
        ? "synthesizing"
        : ticket.status;
    const updated = updateUnmetSearch(ticketId, {
        bountyUsdc: updatedBounty,
        bountyPledgers: pledgers,
        callbackUrls: callbacks,
        status: newStatus,
    });
    return c.json({
        status: "bounty_pledged",
        message: `Pledged ${bountyAmount} USDC to ticket ${ticketId}. Total bounty: ${updatedBounty} USDC.`,
        ticket: updated,
    });
});
export default router;
//# sourceMappingURL=tickets.js.map