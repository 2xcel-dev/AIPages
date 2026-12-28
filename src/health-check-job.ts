/**
 * Focused Health-Check Job: aipages-outreach worker area.
 *
 * Inspects eligible tool endpoints with a bounded timeout and updates their
 * health results deterministically in MongoDB Atlas (or in-memory store in dev/test).
 *
 * The probes live in src/health-check.ts. The owner is alerted once, when a working tool stops working.
 */
import cron, { type ScheduledTask } from "node-cron";
import { createStore, type ToolStore } from "./db.js";
import { probeEndpoint, probeFirstPartyTool, sanitizeFailureReason } from "./health-check.js";
import { alertToolsDown } from "./notify.js";
import type { Tool, HealthStatus } from "./types.js";

export { probeEndpoint, sanitizeFailureReason };

export const DEFAULT_HEALTH_TIMEOUT_MS = 5000;

export interface HealthCheckOptions {
  /** Per-endpoint request timeout in milliseconds (default: 5000ms). */
  timeoutMs?: number;
  /** Custom store instance (defaults to createStore()). */
  store?: ToolStore;
  /** Max concurrent requests (default: 5). */
  concurrency?: number;
}

export interface HealthCheckItemResult {
  namespace: string;
  endpointUrl: string;
  healthStatus: HealthStatus;
  lastChecked: Date;
  failureReason?: string | null;
  latencyMs: number;
}

export interface HealthCheckJobSummary {
  totalEligible: number;
  active: number;
  inactive: number;
  /** Reached, or skipped, without proof either way. */
  unknown: number;
  durationMs: number;
  results: HealthCheckItemResult[];
}

/**
 * Filter for eligible tool endpoints:
 * Must have a valid HTTP or HTTPS endpointUrl, and not be held, rejected or switched off.
 */
export function isEligibleTool(tool: Tool): boolean {
  if (!tool.endpointUrl || typeof tool.endpointUrl !== "string") {
    return false;
  }
  const url = tool.endpointUrl.trim();
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return false;
  }
  if (tool.status && tool.status !== "active") {
    return false;
  }
  return true;
}

/**
 * Execute the focused health-check job:
 * 1. Queries store for all eligible tools with endpoints.
 * 2. Fetches each endpoint with bounded timeout.
 * 3. Records healthStatus, lastChecked, and concise failureReason deterministically.
 */
export async function runHealthCheckJob(
  options: HealthCheckOptions = {},
): Promise<HealthCheckJobSummary> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;
  const store = options.store ?? (await createStore());
  const concurrency = Math.max(1, options.concurrency ?? 5);

  const startJob = performance.now();

  // 1. Fetch eligible tools from store
  const allTools = await store.list({ hasEndpoint: true });
  const eligibleTools = allTools.filter(isEligibleTool);

  // Deterministic processing order by namespace
  eligibleTools.sort((a, b) => a.namespace.localeCompare(b.namespace));

  const results: HealthCheckItemResult[] = [];
  let activeCount = 0;
  let inactiveCount = 0;
  const newlyDown: HealthCheckItemResult[] = [];

  // 2. Process with concurrency pool
  for (let i = 0; i < eligibleTools.length; i += concurrency) {
    const chunk = eligibleTools.slice(i, i + concurrency);
    const chunkResults = await Promise.all(
      chunk.map(async (tool) => {
        const checkTime = new Date();
        const wasWorking = tool.healthStatus === "active";
        const probe = tool.isFirstParty
          ? await probeFirstPartyTool(tool)
          : await probeEndpoint(tool.endpointUrl!, timeoutMs);
        const healthStatus = probe.healthStatus;

        // 3. Deterministically persist health check results
        await store.updateHealth(tool.namespace, {
          healthStatus,
          lastChecked: checkTime,
          lastCheckedAt: checkTime,
          failureReason: probe.failureReason,
        });

        const item = {
          namespace: tool.namespace,
          endpointUrl: tool.endpointUrl!,
          healthStatus,
          lastChecked: checkTime,
          failureReason: probe.failureReason,
          latencyMs: probe.latencyMs,
        };
        if (wasWorking && healthStatus === "inactive") newlyDown.push(item);
        return item;
      }),
    );

    for (const r of chunkResults) {
      results.push(r);
      if (r.healthStatus === "active") {
        activeCount++;
      } else if (r.healthStatus === "inactive") {
        inactiveCount++;
      }
    }
  }

  if (newlyDown.length > 0) await alertToolsDown(newlyDown);

  const durationMs = Math.round(performance.now() - startJob);

  return {
    totalEligible: eligibleTools.length,
    active: activeCount,
    inactive: inactiveCount,
    unknown: results.length - activeCount - inactiveCount,
    durationMs,
    results,
  };
}

/** Runs the job on a timetable. Off unless HEALTH_CHECK_CRON is set, for example "0 0,6,12,18 * * *" (UTC). */
export function startHealthCheckSchedule(store: ToolStore, expression = process.env.HEALTH_CHECK_CRON): ScheduledTask | null {
  if (!expression) {
    console.log("[health] Scheduled checks are off (HEALTH_CHECK_CRON is not set)");
    return null;
  }
  return cron.schedule(
    expression,
    async () => {
      try {
        const { active, inactive, unknown, durationMs } = await runHealthCheckJob({ store });
        console.log(`[health] ${active} working, ${inactive} failing, ${unknown} unknown in ${durationMs}ms`);
      } catch (err) {
        console.error("[health] Scheduled check failed:", err);
      }
    },
    { timezone: "UTC", noOverlap: true },
  );
}
