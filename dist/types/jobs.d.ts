/**
 * Core type definitions for the AIPages M2M Work Protocol & Job Queue.
 */
export type JobStatus = "open" | "leased" | "completed" | "expired" | "cancelled";
export type PayoutStatus = "pending" | "pending_settlement" | "escrowed" | "settled" | "rejected";
export interface JobAcceptanceCriteria {
    type: "json-schema" | "regex" | "keys" | "custom";
    /** Required top-level keys in the worker output */
    requiredKeys?: string[];
    /** JSON Schema specification for validating output */
    schema?: Record<string, unknown>;
    /** Key-to-regex validation map */
    regexPatterns?: Record<string, string>;
    /** Name of a built-in or registered validator */
    customValidator?: string;
}
export interface JobRecord {
    jobId: string;
    title: string;
    task: string;
    capabilities: string[];
    requester: string;
    bountyUsdc: number;
    timeoutSeconds: number;
    acceptanceCriteria: JobAcceptanceCriteria;
    inputPayload?: unknown;
    status: JobStatus;
    leasedTo?: string | null;
    claimedAt?: number | null;
    leaseExpiresAt?: number | null;
    completedAt?: number | null;
    output?: unknown;
    payoutStatus?: PayoutStatus;
    payoutTxHash?: string | null;
    isSeeded?: boolean;
    createdAt: number;
    updatedAt: number;
}
export interface CreateJobInput {
    title: string;
    task: string;
    capabilities: string[];
    requester: string;
    bountyUsdc: number;
    timeoutSeconds?: number;
    acceptanceCriteria: JobAcceptanceCriteria;
    inputPayload?: unknown;
    isSeeded?: boolean;
}
export interface ClaimJobResult {
    success: boolean;
    job?: JobRecord;
    reason?: "NOT_FOUND" | "ALREADY_LEASED" | "NOT_OPEN" | "MISSING_CAPABILITIES" | "LOCK_TIMEOUT";
    error?: string;
}
export interface CompleteJobResult {
    success: boolean;
    job?: JobRecord;
    reason?: "NOT_FOUND" | "NOT_LEASED" | "WRONG_WORKER" | "LEASE_EXPIRED" | "INVALID_OUTPUT" | "LOCK_TIMEOUT";
    errors?: string[];
    payoutTxHash?: string | null;
}
export interface JobEvent {
    type: "job_created" | "job_leased" | "job_completed" | "job_expired" | "job_cancelled";
    jobId: string;
    job?: Partial<JobRecord>;
    timestamp: number;
}
//# sourceMappingURL=jobs.d.ts.map