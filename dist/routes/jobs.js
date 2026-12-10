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
import { streamSSE } from "hono/streaming";
import { initJobsStore, listJobs, getJobById, createJob, claimJob, completeJob, cancelJob, jobEvents, } from "../storage/jobsStore.js";
import { BASE_ADDRESS_REGEX } from "./tickets.js";
const router = new Hono();
// Initialize job store on module load
initJobsStore();
/**
 * Validates whether an identity is a valid EVM address or clean agent identifier.
 */
function isValidIdentity(identity) {
    if (typeof identity !== "string")
        return false;
    const trimmed = identity.trim();
    if (BASE_ADDRESS_REGEX.test(trimmed))
        return true;
    // Agent identifier format: alphanumeric with dashes/underscores, 3-64 chars
    return /^[a-zA-Z0-9_-]{3,64}$/.test(trimmed);
}
/**
 * Validates the acceptance criteria structure.
 */
function isValidAcceptanceCriteria(crit) {
    if (!crit || typeof crit !== "object" || Array.isArray(crit))
        return false;
    const c = crit;
    const validTypes = ["keys", "json-schema", "regex", "custom"];
    if (typeof c.type !== "string" || !validTypes.includes(c.type))
        return false;
    if (c.type === "keys") {
        return Array.isArray(c.requiredKeys) && c.requiredKeys.length > 0 &&
            c.requiredKeys.every((k) => typeof k === "string" && k.trim().length > 0);
    }
    if (c.type === "json-schema") {
        return typeof c.schema === "object" && c.schema !== null && !Array.isArray(c.schema);
    }
    if (c.type === "regex") {
        if (typeof c.regexPatterns !== "object" || c.regexPatterns === null)
            return false;
        const entries = Object.entries(c.regexPatterns);
        if (entries.length === 0)
            return false;
        for (const [, pat] of entries) {
            if (typeof pat !== "string" || pat.length > 100)
                return false;
            // ReDoS vulnerability pattern check
            if (/\([^()]*(?:\[[^\]]*\])?[^()]*[+*]\)[+*{]/.test(pat))
                return false;
            try {
                new RegExp(pat);
            }
            catch {
                return false;
            }
        }
        return true;
    }
    if (c.type === "custom") {
        return typeof c.customValidator === "string" && c.customValidator.trim().length > 0;
    }
    return true;
}
/**
 * GET /api/jobs - List available jobs.
 */
router.get("/", (c) => {
    const statusQuery = c.req.query("status");
    const capabilityQuery = c.req.query("capability");
    const minBountyStr = c.req.query("minBounty");
    const limitStr = c.req.query("limit");
    const parsedMinBounty = minBountyStr ? parseFloat(minBountyStr) : undefined;
    const minBounty = parsedMinBounty !== undefined && Number.isFinite(parsedMinBounty) ? parsedMinBounty : undefined;
    const parsedLimit = limitStr ? parseInt(limitStr, 10) : 50;
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 50;
    const jobs = listJobs({
        status: statusQuery,
        capability: capabilityQuery,
        minBounty,
        limit,
    });
    return c.json({
        status: "ok",
        count: jobs.length,
        jobs,
    });
});
/**
 * GET /api/jobs/stream - Real-time SSE stream for autonomous worker nodes.
 */
router.get("/stream", (c) => {
    return streamSSE(c, async (stream) => {
        // Send initial handshake
        await stream.writeSSE({
            data: JSON.stringify({
                type: "connected",
                message: "AIPages M2M Work Stream active",
                timestamp: Date.now(),
            }),
            event: "status",
        });
        // Send currently open jobs summary
        const openJobs = listJobs({ status: "open", limit: 10 });
        await stream.writeSSE({
            data: JSON.stringify({
                type: "open_jobs_snapshot",
                count: openJobs.length,
                jobs: openJobs.map((j) => ({
                    jobId: j.jobId,
                    title: j.title,
                    capabilities: j.capabilities,
                    bountyUsdc: j.bountyUsdc,
                    timeoutSeconds: j.timeoutSeconds,
                })),
                timestamp: Date.now(),
            }),
            event: "snapshot",
        });
        // Register event listener
        const onJobEvent = (event) => {
            try {
                stream.writeSSE({
                    data: JSON.stringify(event),
                    event: event.type,
                });
            }
            catch {
                // Stream write failure handled by abort
            }
        };
        jobEvents.on("event", onJobEvent);
        stream.onAbort(() => {
            jobEvents.off("event", onJobEvent);
        });
        // Keepalive loop (15-second heartbeat)
        while (!stream.aborted) {
            await stream.sleep(15_000);
            try {
                await stream.writeSSE({
                    data: JSON.stringify({ type: "heartbeat", timestamp: Date.now() }),
                    event: "heartbeat",
                });
            }
            catch {
                break;
            }
        }
        jobEvents.off("event", onJobEvent);
    });
});
/**
 * GET /api/jobs/:id - Get a specific job record.
 */
router.get("/:id", (c) => {
    const id = c.req.param("id");
    const job = getJobById(id);
    if (!job) {
        return c.json({ status: "error", error: "Job not found" }, 404);
    }
    return c.json({
        status: "ok",
        job,
    });
});
/**
 * POST /api/jobs - Create and fund a new job/bounty.
 */
router.post("/", async (c) => {
    let body;
    try {
        const raw = await c.req.json();
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
            return c.json({ status: "error", error: "Invalid JSON request body" }, 400);
        }
        body = raw;
    }
    catch {
        return c.json({ status: "error", error: "Invalid JSON request body" }, 400);
    }
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const task = typeof body.task === "string" ? body.task.trim() : "";
    const requester = typeof body.requester === "string" ? body.requester.trim() : "";
    const bountyUsdc = Number(body.bountyUsdc);
    const timeoutSeconds = body.timeoutSeconds ? Number(body.timeoutSeconds) : 60;
    const capabilities = Array.isArray(body.capabilities)
        ? body.capabilities.filter((c) => typeof c === "string" && c.trim().length > 0)
        : [];
    if (title.length < 3 || title.length > 120) {
        return c.json({ status: "error", error: "Title must be between 3 and 120 characters" }, 400);
    }
    if (task.length < 5 || task.length > 2000) {
        return c.json({ status: "error", error: "Task description must be between 5 and 2000 characters" }, 400);
    }
    if (capabilities.length === 0) {
        return c.json({ status: "error", error: "At least one capability tag is required" }, 400);
    }
    if (!Number.isFinite(bountyUsdc) || bountyUsdc <= 0 || bountyUsdc > 10_000) {
        return c.json({ status: "error", error: "Bounty must be a positive number up to 10,000 USDC" }, 400);
    }
    if (!isValidIdentity(requester)) {
        return c.json({ status: "error", error: "Requester must be a valid 0x EVM address or agent identifier" }, 400);
    }
    if (!isValidAcceptanceCriteria(body.acceptanceCriteria)) {
        return c.json({
            status: "error",
            error: "Invalid acceptanceCriteria: must specify valid type ('keys', 'json-schema', 'regex', 'custom') and requirements",
        }, 400);
    }
    // Verification Gate: x402 Payment Settlement or Playground Sandbox
    const isPlayground = c.req.header("x-playground-test") === "true";
    const isTestEnv = process.env.NODE_ENV === "test";
    const paymentHeader = c.req.header("x-payment") || c.req.header("x-payment-receipt");
    if (!isPlayground && !isTestEnv && !paymentHeader) {
        return c.json({
            status: "payment_required",
            error: "USDC escrow payment receipt or voucher required to post funded bounty on Base Mainnet",
            x402: {
                chain: "base",
                chainId: 8453,
                token: "USDC",
                contract: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
                escrowRecipient: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
                amountUsdc: bountyUsdc,
            },
        }, 402);
    }
    const job = createJob({
        title,
        task,
        capabilities,
        requester,
        bountyUsdc,
        timeoutSeconds,
        acceptanceCriteria: body.acceptanceCriteria,
        inputPayload: body.inputPayload,
        isSeeded: false,
    });
    return c.json({
        status: "created",
        jobId: job.jobId,
        job,
    }, 201);
});
/**
 * POST /api/jobs/:id/claim - Atomically lease a job to an autonomous worker.
 */
router.post("/:id/claim", async (c) => {
    const jobId = c.req.param("id");
    let body;
    try {
        const raw = await c.req.json();
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
            return c.json({ status: "error", error: "Invalid JSON request body" }, 400);
        }
        body = raw;
    }
    catch {
        return c.json({ status: "error", error: "Invalid JSON request body" }, 400);
    }
    const worker = typeof body.worker === "string" ? body.worker.trim() : "";
    if (!isValidIdentity(worker)) {
        return c.json({ status: "error", error: "Worker must be a valid 0x EVM address or agent identifier" }, 400);
    }
    const workerCapabilities = Array.isArray(body.workerCapabilities)
        ? body.workerCapabilities.filter((c) => typeof c === "string")
        : undefined;
    const result = await claimJob(jobId, worker, workerCapabilities);
    if (!result.success) {
        if (result.reason === "NOT_FOUND") {
            return c.json({ status: "error", error: result.error }, 404);
        }
        if (result.reason === "ALREADY_LEASED") {
            return c.json({ status: "error", error: result.error }, 409);
        }
        if (result.reason === "MISSING_CAPABILITIES") {
            return c.json({ status: "error", error: result.error }, 403);
        }
        return c.json({ status: "error", error: result.error }, 400);
    }
    const job = result.job;
    return c.json({
        status: "leased",
        jobId: job.jobId,
        leaseExpiresAt: job.leaseExpiresAt,
        timeoutSeconds: job.timeoutSeconds,
        task: job.task,
        inputPayload: job.inputPayload,
        acceptanceCriteria: job.acceptanceCriteria,
    });
});
/**
 * POST /api/jobs/:id/complete - Submit worker output with two-phase verification.
 */
router.post("/:id/complete", async (c) => {
    const jobId = c.req.param("id");
    let body;
    try {
        const raw = await c.req.json();
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
            return c.json({ status: "error", error: "Invalid JSON request body" }, 400);
        }
        body = raw;
    }
    catch {
        return c.json({ status: "error", error: "Invalid JSON request body" }, 400);
    }
    const worker = typeof body.worker === "string" ? body.worker.trim() : "";
    if (!isValidIdentity(worker)) {
        return c.json({ status: "error", error: "Worker must be a valid 0x EVM address or agent identifier" }, 400);
    }
    const output = body.output;
    const result = await completeJob(jobId, worker, output);
    if (!result.success) {
        if (result.reason === "NOT_FOUND") {
            return c.json({ status: "error", error: "Job does not exist" }, 404);
        }
        if (result.reason === "NOT_LEASED") {
            return c.json({ status: "error", error: result.errors?.[0] }, 400);
        }
        if (result.reason === "WRONG_WORKER") {
            return c.json({ status: "error", error: result.errors?.[0] }, 403);
        }
        if (result.reason === "LEASE_EXPIRED") {
            return c.json({ status: "error", error: result.errors?.[0] }, 410);
        }
        if (result.reason === "INVALID_OUTPUT") {
            return c.json({
                status: "rejected",
                error: "Output failed acceptance criteria validation",
                errors: result.errors,
                settled: false,
            }, 422);
        }
        return c.json({ status: "error", errors: result.errors }, 400);
    }
    return c.json({
        status: "completed",
        jobId: result.job.jobId,
        payoutStatus: result.job.payoutStatus ?? "pending_settlement",
        payoutTxHash: result.payoutTxHash ?? null,
        message: "Output verified against acceptance criteria. On-chain USDC payout is pending settlement (automated escrow not yet enabled).",
    });
});
/**
 * POST /api/jobs/:id/cancel - Cancel an open job.
 */
router.post("/:id/cancel", async (c) => {
    const jobId = c.req.param("id");
    let body;
    try {
        const raw = await c.req.json();
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
            return c.json({ status: "error", error: "Invalid JSON request body" }, 400);
        }
        body = raw;
    }
    catch {
        return c.json({ status: "error", error: "Invalid JSON request body" }, 400);
    }
    const requester = typeof body.requester === "string" ? body.requester.trim() : "";
    if (!isValidIdentity(requester)) {
        return c.json({ status: "error", error: "Valid requester identity required" }, 400);
    }
    const result = cancelJob(jobId, requester);
    if (!result.success) {
        return c.json({ status: "error", error: result.error }, 400);
    }
    return c.json({
        status: "cancelled",
        jobId: result.job.jobId,
    });
});
export default router;
//# sourceMappingURL=jobs.js.map