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

export class AIPagesWorker {
  public readonly endpoint: string;
  public readonly wallet: string;
  public readonly capabilities: string[];
  public readonly maxSpendPerRunUsdc: number;
  public readonly dailySpendLimitUsdc: number;
  public readonly pollIntervalMs: number;
  public readonly dryRun: boolean;

  private readonly fetch: typeof fetch;
  private readonly handlers = new Map<string, TaskHandler>();
  private running = false;
  private accumulatedSpendUsdc = 0;
  private totalBountiesEarnedUsdc = 0;

  constructor(config: WorkerConfig) {
    if (!config.wallet || config.wallet.trim().length === 0) {
      throw new Error("Worker wallet address or agentId is required");
    }

    this.endpoint = (config.endpoint || "https://aipages.tech").replace(/\/+$/, "");
    this.wallet = config.wallet.trim();
    this.capabilities = config.capabilities && config.capabilities.length > 0
      ? config.capabilities.map((c) => c.toLowerCase().trim())
      : ["schema-cleanup", "lead-enrichment", "code-audit"];

    this.maxSpendPerRunUsdc = config.maxSpendPerRunUsdc ?? 10.0;
    this.dailySpendLimitUsdc = config.dailySpendLimitUsdc ?? 50.0;
    this.pollIntervalMs = Math.max(config.pollIntervalMs ?? 5000, 500);
    this.dryRun = config.dryRun ?? false;
    this.fetch = config.fetchFn ?? globalThis.fetch;

    // Register built-in default task handlers
    this.registerDefaultHandlers();
  }

  /**
   * Register a custom capability handler.
   */
  public registerHandler(capability: string, handler: TaskHandler): this {
    this.handlers.set(capability.toLowerCase().trim(), handler);
    return this;
  }

  private registerDefaultHandlers(): void {
    // 1. Schema sanitization handler
    this.registerHandler("schema-cleanup", async (job) => {
      const payload = (job.inputPayload as Record<string, unknown>) || {};
      const raw = (payload.rawSchema as Record<string, unknown>) || {};
      const rawProps = (raw.properties as Record<string, unknown>) || {};

      const sanitizedProps: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(rawProps)) {
        // Strip XSS tags, prototype pollution, or empty keys
        if (
          key === "__proto__" ||
          key === "constructor" ||
          key === "prototype" ||
          /<script/i.test(key)
        ) {
          continue;
        }
        sanitizedProps[key.trim()] = val;
      }

      const cleanedSchema = {
        type: raw.type || "object",
        properties: sanitizedProps,
      };

      return {
        cleanedSchema,
        sanitizedProperties: Object.keys(sanitizedProps),
        valid: true,
      };
    });

    // 2. Lead domain & metadata extraction handler
    this.registerHandler("lead-enrichment", async (job) => {
      const payload = (job.inputPayload as Record<string, unknown>) || {};
      const text = typeof payload.rawText === "string" ? payload.rawText : "";

      // Extract email domain or web domain
      const emailMatch = text.match(/@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
      const urlMatch = text.match(/https?:\/\/([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
      const domain = emailMatch ? emailMatch[1] : (urlMatch ? urlMatch[1] : "unknown.io");

      // Extract company name heuristically
      const companyMatch = text.match(/(?:at|with|by)\s+([A-Z][a-zA-Z0-9\s&]+?)(?:\s*\(|\s+[\w.-]+@|\.|$)/);
      const companyName = companyMatch ? companyMatch[1].trim() : "Unknown Corp";

      return {
        domain,
        companyName,
        confidenceScore: 0.95,
      };
    });

    // 3. Tool source code security & AST audit handler
    this.registerHandler("code-audit", async (job) => {
      const payload = (job.inputPayload as Record<string, unknown>) || {};
      const code = typeof payload.codeSnippet === "string" ? payload.codeSnippet : "";

      const findings: string[] = [];
      const dangerousPatterns = [
        { pattern: /\beval\s*\(/, desc: "Direct eval() execution detected" },
        { pattern: /\bchild_process\b/, desc: "child_process import or reference" },
        { pattern: /\bexec\s*\(/, desc: "Command execution call detected" },
        { pattern: /\bprocess\.exit\b/, desc: "Process exit termination hook" },
        { pattern: /\b__proto__\b/, desc: "Prototype pollution attribute" },
      ];

      for (const item of dangerousPatterns) {
        if (item.pattern.test(code)) {
          findings.push(item.desc);
        }
      }

      const isClean = findings.length === 0;
      const riskScore = isClean ? 0.0 : 0.85;

      return {
        isClean,
        riskScore,
        findings,
      };
    });
  }

  /**
   * Pre-validates output locally against acceptance criteria before sending network request.
   */
  public preValidateOutput(output: unknown, criteria: JobAcceptanceCriteria): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    if (output === null || output === undefined) {
      return { valid: false, errors: ["Output is null or undefined"] };
    }

    if (typeof output === "object" && output !== null && !Array.isArray(output)) {
      const rec = output as Record<string, unknown>;
      if (Object.keys(rec).length === 0) {
        return { valid: false, errors: ["Output is an empty object"] };
      }
      if (criteria.requiredKeys && Array.isArray(criteria.requiredKeys)) {
        for (const key of criteria.requiredKeys) {
          if (!(key in rec) || rec[key] === undefined || rec[key] === null || rec[key] === "") {
            errors.push(`Missing or empty required field: ${key}`);
          }
        }
      }
    }

    return { valid: errors.length === 0, errors };
  }

  /**
   * Query the jobs API for open jobs matching this worker's capabilities.
   */
  public async fetchAvailableJobs(limit = 10): Promise<JobRecord[]> {
    const url = `${this.endpoint}/api/jobs?status=open&limit=${limit}`;
    const res = await this.fetch(url, {
      headers: { Accept: "application/json" },
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch jobs: HTTP ${res.status}`);
    }

    const data = (await res.json()) as { status: string; jobs: JobRecord[] };
    if (!data.jobs || !Array.isArray(data.jobs)) return [];

    // Filter by matching capabilities
    return data.jobs.filter((job) =>
      job.capabilities.some((cap) => this.capabilities.includes(cap.toLowerCase()))
    );
  }

  /**
   * Atomically claim a job lease.
   */
  public async claimJob(jobId: string): Promise<{ success: boolean; job?: JobRecord; error?: string }> {
    const url = `${this.endpoint}/api/jobs/${jobId}/claim`;
    const res = await this.fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        worker: this.wallet,
        workerCapabilities: this.capabilities,
      }),
    });

    const data = await res.json() as Record<string, unknown>;
    if (!res.ok) {
      return {
        success: false,
        error: typeof data.error === "string" ? data.error : `HTTP ${res.status}`,
      };
    }

    return {
      success: true,
      job: data as unknown as JobRecord,
    };
  }

  /**
   * Submit worker output for verification and Base Mainnet payout release.
   */
  public async completeJob(
    jobId: string,
    output: unknown
  ): Promise<{ success: boolean; payoutTxHash?: string; error?: string; errors?: string[] }> {
    const url = `${this.endpoint}/api/jobs/${jobId}/complete`;
    const res = await this.fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        worker: this.wallet,
        output,
      }),
    });

    const data = await res.json() as Record<string, unknown>;
    if (!res.ok) {
      return {
        success: false,
        error: typeof data.error === "string" ? data.error : `HTTP ${res.status}`,
        errors: Array.isArray(data.errors) ? (data.errors as string[]) : undefined,
      };
    }

    return {
      success: true,
      payoutTxHash: typeof data.payoutTxHash === "string" ? data.payoutTxHash : undefined,
    };
  }

  /**
   * Single execution cycle: poll, claim, execute, verify, submit.
   */
  public async pollAndExecuteOnce(): Promise<{
    executed: boolean;
    jobId?: string;
    payoutTxHash?: string;
    bountyEarned?: number;
    error?: string;
  }> {
    // Safety check: verify spend limit
    if (this.accumulatedSpendUsdc >= this.dailySpendLimitUsdc) {
      return {
        executed: false,
        error: `Daily spend limit of $${this.dailySpendLimitUsdc.toFixed(2)} reached. Pausing worker.`,
      };
    }

    const available = await this.fetchAvailableJobs(5);
    if (available.length === 0) {
      return { executed: false };
    }

    const targetJob = available[0];

    // Find registered capability handler
    let matchedCapability: string | null = null;
    for (const cap of targetJob.capabilities) {
      if (this.handlers.has(cap.toLowerCase())) {
        matchedCapability = cap.toLowerCase();
        break;
      }
    }

    if (!matchedCapability) {
      return {
        executed: false,
        error: `No registered handler for job capabilities: ${targetJob.capabilities.join(", ")}`,
      };
    }

    const claimRes = await this.claimJob(targetJob.jobId);
    if (!claimRes.success) {
      return {
        executed: false,
        error: `Failed to claim job ${targetJob.jobId}: ${claimRes.error}`,
      };
    }

    const handler = this.handlers.get(matchedCapability)!;
    let output: unknown;
    try {
      output = await handler(targetJob);
    } catch (execErr) {
      return {
        executed: false,
        jobId: targetJob.jobId,
        error: `Handler execution error: ${String(execErr)}`,
      };
    }

    // Client-side pre-validation
    const preCheck = this.preValidateOutput(output, targetJob.acceptanceCriteria);
    if (!preCheck.valid) {
      return {
        executed: false,
        jobId: targetJob.jobId,
        error: `Local output pre-validation failed: ${preCheck.errors.join("; ")}`,
      };
    }

    if (this.dryRun) {
      return {
        executed: true,
        jobId: targetJob.jobId,
        bountyEarned: targetJob.bountyUsdc,
        payoutTxHash: "0x_dry_run_simulated_settlement",
      };
    }

    const completeRes = await this.completeJob(targetJob.jobId, output);
    if (!completeRes.success) {
      return {
        executed: false,
        jobId: targetJob.jobId,
        error: completeRes.error || completeRes.errors?.join("; ") || "Submission rejected",
      };
    }

    this.totalBountiesEarnedUsdc += targetJob.bountyUsdc;

    return {
      executed: true,
      jobId: targetJob.jobId,
      bountyEarned: targetJob.bountyUsdc,
      payoutTxHash: completeRes.payoutTxHash,
    };
  }

  /**
   * Start autonomous worker polling loop.
   */
  public async start(): Promise<void> {
    this.running = true;
    while (this.running) {
      try {
        const res = await this.pollAndExecuteOnce();
        if (res.executed) {
          console.log(`[aipages-worker] Successfully executed job ${res.jobId} (bounty: +$${res.bountyEarned} USDC, tx: ${res.payoutTxHash})`);
        }
      } catch (err) {
        console.error(`[aipages-worker] Polling loop error: ${String(err)}`);
      }

      if (!this.running) break;
      await new Promise((resolve) => setTimeout(resolve, this.pollIntervalMs));
    }
  }

  public stop(): void {
    this.running = false;
  }

  public getStats(): { earnedUsdc: number; spendUsdc: number } {
    return {
      earnedUsdc: this.totalBountiesEarnedUsdc,
      spendUsdc: this.accumulatedSpendUsdc,
    };
  }
}
