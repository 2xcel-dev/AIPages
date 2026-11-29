import { EventEmitter } from "node:events";
import type { JobRecord, JobStatus, CreateJobInput, ClaimJobResult, CompleteJobResult, JobAcceptanceCriteria } from "../types/jobs.js";
/** Global event emitter for Server-Sent Events (SSE) broadcasting */
export declare const jobEvents: EventEmitter<[never]>;
export declare function initJobsStore(forceReload?: boolean): Map<string, JobRecord>;
export declare function reclaimExpiredLeases(): boolean;
/**
 * Validates worker output against the job's acceptance criteria.
 * Returns errors array. If valid, errors is empty.
 */
export declare function validateJobOutput(output: unknown, criteria: JobAcceptanceCriteria): {
    valid: boolean;
    errors: string[];
};
export declare function listJobs(filters?: {
    status?: JobStatus;
    capability?: string;
    minBounty?: number;
    limit?: number;
}): JobRecord[];
export declare function getJobById(jobId: string): JobRecord | null;
export declare function createJob(input: CreateJobInput): JobRecord;
export declare function claimJob(jobId: string, worker: string, workerCapabilities?: string[]): Promise<ClaimJobResult>;
export declare function completeJob(jobId: string, worker: string, output: unknown): Promise<CompleteJobResult>;
export declare function cancelJob(jobId: string, requester: string): {
    success: boolean;
    job?: JobRecord;
    error?: string;
};
/**
 * Resets the in-memory store for isolated unit test runs.
 */
export declare function resetJobsStoreForTesting(): void;
//# sourceMappingURL=jobsStore.d.ts.map