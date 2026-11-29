/**
 * AIPages Machine-to-Machine (M2M) Job Queue & Worker Protocol Router.
 *
 * Endpoints:
 * - GET  /api/jobs          - List available jobs and bounties (filtered by capability, status, minBounty)
 * - GET  /api/jobs/stream   - Real-time Server-Sent Events (SSE) stream for worker nodes
 * - GET  /api/jobs/:id      - Get single job record and acceptance criteria
 * - POST /api/jobs          - Post a new job/bounty with x402 escrow or sandbox verification
 * - POST /api/jobs/:id/claim    - Atomically claim/lease a job (30-600s lease window)
 * - POST /api/jobs/:id/complete - Submit worker output with two-phase verification before payout release
 * - POST /api/jobs/:id/cancel   - Cancel an open job before it is leased
 */
import { Hono } from "hono";
declare const router: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default router;
//# sourceMappingURL=jobs.d.ts.map