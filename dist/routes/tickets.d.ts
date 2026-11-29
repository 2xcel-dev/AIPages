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
declare const router: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare const BASE_ADDRESS_REGEX: RegExp;
export declare function isValidCallbackUrl(urlStr: unknown): urlStr is string;
export declare function sanitizeBountyAmount(val: unknown): number;
export default router;
//# sourceMappingURL=tickets.d.ts.map