/**
 * Durable Job Store & Output Verification Gate for the AIPages M2M Work Protocol.
 *
 * Implements:
 * - Atomic lease management with lease timeout reclamation
 * - Rigorous two-phase output verification (structural, required keys, JSON Schema, regex)
 * - Seeded micro-liquidity tasks ($0.05 - $0.25 USDC) for immediate worker discovery
 * - Event bus for SSE job streaming
 * - Persistence to .data/jobs.json with in-memory caching
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import Ajv from "ajv";
const ajv = new Ajv({ allErrors: true, strict: false });
const DATA_DIR = path.resolve(process.cwd(), ".data");
const JOBS_FILE_PATH = path.resolve(DATA_DIR, "jobs.json");
/** Global event emitter for Server-Sent Events (SSE) broadcasting */
export const jobEvents = new EventEmitter();
jobEvents.setMaxListeners(100);
// In-memory locks to guarantee atomicity during claim and complete operations
const claimLocks = new Set();
// Cached jobs dictionary
let inMemoryJobs = null;
// Initial seeded micro-jobs to provide immediate liquidity
const SEEDED_MICRO_JOBS = [
    {
        title: "JSON Schema Sanitization & Dead Property Removal",
        task: "Sanitize an untrusted JSON schema, stripping XSS vectors, circular prototype mutations, and extraneous meta keys.",
        capabilities: ["schema-cleanup", "json-sanitize"],
        requester: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
        bountyUsdc: 0.10,
        timeoutSeconds: 60,
        isSeeded: true,
        inputPayload: {
            rawSchema: {
                type: "object",
                properties: {
                    username: { type: "string" },
                    "<script>alert(1)</script>": { type: "string" },
                    __proto__: { admin: true },
                },
            },
        },
        acceptanceCriteria: {
            type: "keys",
            requiredKeys: ["cleanedSchema", "sanitizedProperties", "valid"],
        },
    },
    {
        title: "Autonomous Lead Domain & Company Extraction",
        task: "Parse unstructured company text and email signatures to extract the canonical root domain, formal company name, and score.",
        capabilities: ["lead-enrichment", "text-extraction"],
        requester: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
        bountyUsdc: 0.15,
        timeoutSeconds: 60,
        isSeeded: true,
        inputPayload: {
            rawText: "Contact: Alex Chen at CloudScale AI Systems (alex@cloudscale-infra.io). Enterprise vector infrastructure.",
        },
        acceptanceCriteria: {
            type: "keys",
            requiredKeys: ["domain", "companyName", "confidenceScore"],
        },
    },
    {
        title: "Synthesized Tool Code Security & AST Audit",
        task: "Analyze candidate tool source code for dangerous global executions, child_process spawns, or file system access.",
        capabilities: ["code-audit", "security-scan"],
        requester: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
        bountyUsdc: 0.20,
        timeoutSeconds: 60,
        isSeeded: true,
        inputPayload: {
            codeSnippet: "export async function executeTool(input: { text: string }) { return { reversed: input.text.split('').reverse().join('') }; }",
        },
        acceptanceCriteria: {
            type: "keys",
            requiredKeys: ["isClean", "riskScore", "findings"],
        },
    },
];
function ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
        try {
            fs.mkdirSync(DATA_DIR, { recursive: true });
        }
        catch {
            // In-memory fallback if file system is read-only
        }
    }
}
function persistJobsToDisk() {
    if (!inMemoryJobs)
        return;
    try {
        ensureDataDir();
        const records = {};
        for (const [id, job] of inMemoryJobs.entries()) {
            records[id] = job;
        }
        fs.writeFileSync(JOBS_FILE_PATH, JSON.stringify(records, null, 2), "utf-8");
    }
    catch (err) {
        // Disk write failure logged non-critically
    }
}
export function initJobsStore(forceReload = false) {
    if (inMemoryJobs && !forceReload) {
        reclaimExpiredLeasesInternal(inMemoryJobs);
        return inMemoryJobs;
    }
    const map = new Map();
    ensureDataDir();
    if (fs.existsSync(JOBS_FILE_PATH)) {
        try {
            const content = fs.readFileSync(JOBS_FILE_PATH, "utf-8");
            const parsed = JSON.parse(content);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                for (const [id, rec] of Object.entries(parsed)) {
                    if (rec && typeof rec === "object") {
                        map.set(id, rec);
                    }
                }
            }
        }
        catch {
            // JSON parse error, start fresh
        }
    }
    // Seed default liquidity if catalog is empty
    if (map.size === 0) {
        const now = Date.now();
        for (let i = 0; i < SEEDED_MICRO_JOBS.length; i++) {
            const seed = SEEDED_MICRO_JOBS[i];
            const jobId = `job_seed_${i + 1}_${seed.capabilities[0]}`;
            const record = {
                jobId,
                title: seed.title,
                task: seed.task,
                capabilities: [...seed.capabilities],
                requester: seed.requester,
                bountyUsdc: seed.bountyUsdc,
                timeoutSeconds: seed.timeoutSeconds || 60,
                acceptanceCriteria: seed.acceptanceCriteria,
                inputPayload: seed.inputPayload,
                status: "open",
                leasedTo: null,
                claimedAt: null,
                leaseExpiresAt: null,
                completedAt: null,
                output: null,
                payoutStatus: "pending",
                payoutTxHash: null,
                isSeeded: true,
                createdAt: now - (SEEDED_MICRO_JOBS.length - i) * 60_000,
                updatedAt: now,
            };
            map.set(jobId, record);
        }
        inMemoryJobs = map;
        persistJobsToDisk();
    }
    else {
        inMemoryJobs = map;
    }
    reclaimExpiredLeasesInternal(inMemoryJobs);
    return inMemoryJobs;
}
/**
 * Sweeps leased jobs and automatically restores expired leases back to "open" state.
 */
function reclaimExpiredLeasesInternal(jobsMap) {
    const now = Date.now();
    let modified = false;
    for (const job of jobsMap.values()) {
        if (job.status === "leased" && job.leaseExpiresAt && now > job.leaseExpiresAt) {
            job.status = "open";
            job.leasedTo = null;
            job.leaseExpiresAt = null;
            job.claimedAt = null;
            job.updatedAt = now;
            modified = true;
            const event = {
                type: "job_expired",
                jobId: job.jobId,
                job: { status: "open", leaseExpiresAt: null, leasedTo: null },
                timestamp: now,
            };
            jobEvents.emit("event", event);
        }
    }
    if (modified) {
        persistJobsToDisk();
    }
    return modified;
}
export function reclaimExpiredLeases() {
    const store = inMemoryJobs ?? initJobsStore();
    return reclaimExpiredLeasesInternal(store);
}
/**
 * Validates worker output against the job's acceptance criteria.
 * Returns errors array. If valid, errors is empty.
 */
export function validateJobOutput(output, criteria) {
    const errors = [];
    // 1. Mandatory non-empty check
    if (output === null || output === undefined) {
        return { valid: false, errors: ["Worker output payload is null or undefined"] };
    }
    if (typeof output === "string") {
        if (output.trim().length === 0) {
            return { valid: false, errors: ["Worker output is an empty string"] };
        }
        // String output without schema/keys is valid if non-empty
        if (!criteria.requiredKeys && !criteria.schema && !criteria.regexPatterns) {
            return { valid: true, errors: [] };
        }
    }
    if (typeof output === "object") {
        if (Array.isArray(output)) {
            if (output.length === 0) {
                return { valid: false, errors: ["Worker output is an empty array"] };
            }
        }
        else {
            if (Object.keys(output).length === 0) {
                return { valid: false, errors: ["Worker output is an empty object"] };
            }
        }
    }
    const outRecord = (typeof output === "object" && output !== null && !Array.isArray(output))
        ? output
        : null;
    // 2. Required keys check
    if (criteria.requiredKeys && Array.isArray(criteria.requiredKeys) && criteria.requiredKeys.length > 0) {
        if (!outRecord) {
            errors.push("Output must be a JSON object with required properties");
        }
        else {
            for (const key of criteria.requiredKeys) {
                if (!(key in outRecord)) {
                    errors.push(`Missing required output field: '${key}'`);
                }
                else {
                    const val = outRecord[key];
                    if (val === undefined || val === null || val === "") {
                        errors.push(`Field '${key}' cannot be null, undefined, or empty`);
                    }
                }
            }
        }
    }
    // 3. Regex patterns check
    if (criteria.regexPatterns && typeof criteria.regexPatterns === "object") {
        if (!outRecord) {
            errors.push("Output must be a JSON object to match regex patterns");
        }
        else {
            for (const [field, rawPattern] of Object.entries(criteria.regexPatterns)) {
                if (typeof rawPattern !== "string" || rawPattern.length > 100) {
                    errors.push(`Invalid pattern for field '${field}': pattern too long or not a string`);
                    continue;
                }
                // Protect against ReDoS nested quantifiers
                if (/\([^()]*(?:\[[^\]]*\])?[^()]*[+*]\)[+*{]/.test(rawPattern)) {
                    errors.push(`Unsafe pattern detected for field '${field}': potential catastrophic backtracking (ReDoS)`);
                    continue;
                }
                try {
                    const regex = new RegExp(rawPattern);
                    const val = String(outRecord[field] ?? "");
                    if (!regex.test(val)) {
                        errors.push(`Field '${field}' failed regex constraint: /${rawPattern}/`);
                    }
                }
                catch {
                    errors.push(`Invalid regex specification for field '${field}'`);
                }
            }
        }
    }
    // 4. JSON Schema validation (Ajv)
    if (criteria.schema && typeof criteria.schema === "object") {
        try {
            const validate = ajv.compile(criteria.schema);
            const passed = validate(output);
            if (!passed && validate.errors) {
                for (const err of validate.errors) {
                    errors.push(`Schema validation: ${err.instancePath || "/"} ${err.message}`);
                }
            }
        }
        catch (compileErr) {
            errors.push(`Invalid JSON Schema definition in acceptance criteria: ${String(compileErr)}`);
        }
    }
    return {
        valid: errors.length === 0,
        errors,
    };
}
export function listJobs(filters) {
    const store = inMemoryJobs ?? initJobsStore();
    reclaimExpiredLeasesInternal(store);
    let results = Array.from(store.values());
    if (filters?.status) {
        results = results.filter((j) => j.status === filters.status);
    }
    if (filters?.capability) {
        const targetCap = filters.capability.toLowerCase().trim();
        results = results.filter((j) => j.capabilities.some((c) => c.toLowerCase() === targetCap));
    }
    if (typeof filters?.minBounty === "number" && filters.minBounty > 0) {
        results = results.filter((j) => j.bountyUsdc >= filters.minBounty);
    }
    // Sort: newest open jobs first, then by bounty descending
    results.sort((a, b) => {
        if (a.status === "open" && b.status !== "open")
            return -1;
        if (b.status === "open" && a.status !== "open")
            return 1;
        return b.bountyUsdc - a.bountyUsdc || b.createdAt - a.createdAt;
    });
    const rawLimit = Number(filters?.limit);
    const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 50, 1), 100);
    return results.slice(0, limit);
}
export function getJobById(jobId) {
    const store = inMemoryJobs ?? initJobsStore();
    reclaimExpiredLeasesInternal(store);
    return store.get(jobId) || null;
}
export function createJob(input) {
    const store = inMemoryJobs ?? initJobsStore();
    const now = Date.now();
    const randomSuffix = crypto.randomBytes(4).toString("hex");
    const jobId = `job_${now.toString(36)}_${randomSuffix}`;
    const record = {
        jobId,
        title: input.title.trim(),
        task: input.task.trim(),
        capabilities: input.capabilities.map((c) => c.toLowerCase().trim()),
        requester: input.requester.trim(),
        bountyUsdc: Math.min(Math.round(input.bountyUsdc * 100) / 100, 10_000),
        timeoutSeconds: Math.min(Math.max(input.timeoutSeconds || 60, 10), 600),
        acceptanceCriteria: input.acceptanceCriteria,
        inputPayload: input.inputPayload ?? null,
        status: "open",
        leasedTo: null,
        claimedAt: null,
        leaseExpiresAt: null,
        completedAt: null,
        output: null,
        payoutStatus: "pending",
        payoutTxHash: null,
        isSeeded: input.isSeeded || false,
        createdAt: now,
        updatedAt: now,
    };
    store.set(jobId, record);
    persistJobsToDisk();
    const event = {
        type: "job_created",
        jobId,
        job: record,
        timestamp: now,
    };
    jobEvents.emit("event", event);
    return record;
}
export async function claimJob(jobId, worker, workerCapabilities) {
    const store = inMemoryJobs ?? initJobsStore();
    // Atomic lock check to prevent race conditions across parallel requests
    if (claimLocks.has(jobId)) {
        return {
            success: false,
            reason: "LOCK_TIMEOUT",
            error: "Concurrent lock active on job. Retry shortly.",
        };
    }
    claimLocks.add(jobId);
    try {
        reclaimExpiredLeasesInternal(store);
        const job = store.get(jobId);
        if (!job) {
            return { success: false, reason: "NOT_FOUND", error: "Job does not exist" };
        }
        if (job.status !== "open") {
            return {
                success: false,
                reason: job.status === "leased" ? "ALREADY_LEASED" : "NOT_OPEN",
                error: job.status === "leased"
                    ? "Job is already leased to another worker node and cannot be claimed"
                    : `Job is currently '${job.status}' and cannot be claimed`,
            };
        }
        // Verify worker capabilities if specified
        if (workerCapabilities && workerCapabilities.length > 0) {
            const normalizedWorkerCaps = workerCapabilities.map((c) => c.toLowerCase().trim());
            const hasAllCapabilities = job.capabilities.every((reqCap) => normalizedWorkerCaps.includes(reqCap.toLowerCase()));
            if (!hasAllCapabilities) {
                return {
                    success: false,
                    reason: "MISSING_CAPABILITIES",
                    error: `Worker lacks required capabilities: ${job.capabilities.join(", ")}`,
                };
            }
        }
        const now = Date.now();
        const leaseExpiresAt = now + job.timeoutSeconds * 1000;
        job.status = "leased";
        job.leasedTo = worker.trim();
        job.claimedAt = now;
        job.leaseExpiresAt = leaseExpiresAt;
        job.updatedAt = now;
        persistJobsToDisk();
        const event = {
            type: "job_leased",
            jobId,
            job: {
                status: "leased",
                leasedTo: job.leasedTo,
                leaseExpiresAt,
            },
            timestamp: now,
        };
        jobEvents.emit("event", event);
        return {
            success: true,
            job,
        };
    }
    finally {
        claimLocks.delete(jobId);
    }
}
export async function completeJob(jobId, worker, output) {
    const store = inMemoryJobs ?? initJobsStore();
    if (claimLocks.has(jobId)) {
        return {
            success: false,
            reason: "LOCK_TIMEOUT",
            errors: ["Concurrent operation active on job. Retry shortly."],
        };
    }
    claimLocks.add(jobId);
    try {
        reclaimExpiredLeasesInternal(store);
        const job = store.get(jobId);
        if (!job) {
            return {
                success: false,
                reason: "NOT_FOUND",
                errors: ["Job does not exist"],
            };
        }
        if (job.status !== "leased") {
            return {
                success: false,
                reason: "NOT_LEASED",
                errors: [`Cannot complete job in status '${job.status}'`],
            };
        }
        if (job.leasedTo?.toLowerCase() !== worker.toLowerCase().trim()) {
            return {
                success: false,
                reason: "WRONG_WORKER",
                errors: ["Job lease belongs to a different worker node"],
            };
        }
        const now = Date.now();
        if (job.leaseExpiresAt && now > job.leaseExpiresAt) {
            job.status = "open";
            job.leasedTo = null;
            job.leaseExpiresAt = null;
            job.claimedAt = null;
            persistJobsToDisk();
            return {
                success: false,
                reason: "LEASE_EXPIRED",
                errors: ["Job lease expired before completion was submitted"],
            };
        }
        // Two-phase output verification gate
        const validation = validateJobOutput(output, job.acceptanceCriteria);
        if (!validation.valid) {
            return {
                success: false,
                reason: "INVALID_OUTPUT",
                errors: validation.errors,
            };
        }
        // Automated on-chain escrow settlement is not yet active; do not fabricate tx hashes.
        job.status = "completed";
        job.output = output;
        job.completedAt = now;
        job.payoutStatus = "pending_settlement";
        job.payoutTxHash = null;
        job.updatedAt = now;
        persistJobsToDisk();
        const event = {
            type: "job_completed",
            jobId,
            job: {
                status: "completed",
                payoutStatus: "pending_settlement",
                payoutTxHash: null,
            },
            timestamp: now,
        };
        jobEvents.emit("event", event);
        return {
            success: true,
            job,
            payoutTxHash: null,
        };
    }
    finally {
        claimLocks.delete(jobId);
    }
}
export function cancelJob(jobId, requester) {
    const store = inMemoryJobs ?? initJobsStore();
    const job = store.get(jobId);
    if (!job) {
        return { success: false, error: "Job does not exist" };
    }
    if (job.status !== "open") {
        return {
            success: false,
            error: `Cannot cancel job in '${job.status}' state (only 'open' jobs can be cancelled)`,
        };
    }
    if (job.requester.toLowerCase() !== requester.toLowerCase().trim()) {
        return { success: false, error: "Only the job requester can cancel this job" };
    }
    const now = Date.now();
    job.status = "cancelled";
    job.updatedAt = now;
    persistJobsToDisk();
    const event = {
        type: "job_cancelled",
        jobId,
        timestamp: now,
    };
    jobEvents.emit("event", event);
    return { success: true, job };
}
/**
 * Resets the in-memory store for isolated unit test runs.
 */
export function resetJobsStoreForTesting() {
    inMemoryJobs = new Map();
    claimLocks.clear();
    if (fs.existsSync(JOBS_FILE_PATH)) {
        try {
            fs.unlinkSync(JOBS_FILE_PATH);
        }
        catch {
            // Ignore in-memory only environments
        }
    }
    initJobsStore(true);
}
//# sourceMappingURL=jobsStore.js.map