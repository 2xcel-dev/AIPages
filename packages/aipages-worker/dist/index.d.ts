/**
 * @aipages/worker - Autonomous M2M Worker Client & Execution Engine
 *
 * Provides autonomous polling, task claiming, local output verification,
 * and Base Mainnet settlement for AI agents and worker nodes.
 */
export interface JobAcceptanceCriteria {
    type: "json-schema" | "regex" | "keys" | "custom";
    requiredKeys?: string[];
    schema?: Record<string, unknown>;
    regexPatterns?: Record<string, string>;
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
    status: "open" | "leased" | "completed" | "expired" | "cancelled";
    leasedTo?: string | null;
    claimedAt?: number | null;
    leaseExpiresAt?: number | null;
    completedAt?: number | null;
    output?: unknown;
    payoutStatus?: "pending" | "escrowed" | "settled" | "rejected";
    payoutTxHash?: string | null;
    isSeeded?: boolean;
}
export interface WorkerConfig {
    /** AIPages gateway URL (e.g. "https://aipages.tech" or "http://localhost:3000") */
    endpoint?: string;
    /** Worker's Base Mainnet wallet address (or agentId) to receive USDC bounty payouts */
    wallet: string;
    /** List of capability tags the worker can fulfill */
    capabilities: string[];
    /** Maximum client-side execution budget in USDC per task before stopping */
    maxSpendPerRunUsdc?: number;
    /** Daily spend ceiling to guard against draining rogue endpoints */
    dailySpendLimitUsdc?: number;
    /** Polling interval in milliseconds when idle (default: 5000ms) */
    pollIntervalMs?: number;
    /** Dry-run mode: executes locally without submitting on-chain payout claims */
    dryRun?: boolean;
    /** Custom fetch implementation (optional, useful for tests) */
    fetchFn?: typeof fetch;
}
export type TaskHandler = (job: JobRecord) => Promise<unknown>;
export declare class AIPagesWorker {
    readonly endpoint: string;
    readonly wallet: string;
    readonly capabilities: string[];
    readonly maxSpendPerRunUsdc: number;
    readonly dailySpendLimitUsdc: number;
    readonly pollIntervalMs: number;
    readonly dryRun: boolean;
    private readonly fetch;
    private readonly handlers;
    private running;
    private accumulatedSpendUsdc;
    private totalBountiesEarnedUsdc;
    constructor(config: WorkerConfig);
    /**
     * Register a custom capability handler.
     */
    registerHandler(capability: string, handler: TaskHandler): this;
    private registerDefaultHandlers;
    /**
     * Pre-validates output locally against acceptance criteria before sending network request.
     */
    preValidateOutput(output: unknown, criteria: JobAcceptanceCriteria): {
        valid: boolean;
        errors: string[];
    };
    /**
     * Query the jobs API for open jobs matching this worker's capabilities.
     */
    fetchAvailableJobs(limit?: number): Promise<JobRecord[]>;
    /**
     * Atomically claim a job lease.
     */
    claimJob(jobId: string): Promise<{
        success: boolean;
        job?: JobRecord;
        error?: string;
    }>;
    /**
     * Submit worker output for verification and Base Mainnet payout release.
     */
    completeJob(jobId: string, output: unknown): Promise<{
        success: boolean;
        payoutTxHash?: string;
        error?: string;
        errors?: string[];
    }>;
    /**
     * Single execution cycle: poll, claim, execute, verify, submit.
     */
    pollAndExecuteOnce(): Promise<{
        executed: boolean;
        jobId?: string;
        payoutTxHash?: string;
        bountyEarned?: number;
        error?: string;
    }>;
    /**
     * Start autonomous worker polling loop.
     */
    start(): Promise<void>;
    stop(): void;
    getStats(): {
        earnedUsdc: number;
        spendUsdc: number;
    };
}
//# sourceMappingURL=index.d.ts.map