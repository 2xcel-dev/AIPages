/**
 * PostHog analytics client for AIPages event tracking.
 *
 * Optional — when POSTHOG_API_KEY is not set, all calls are no-ops.
 * Tracks tool invocations, submissions, searches, and x402 payments.
 */
import { PostHog } from "posthog-node";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const UNMET_SEARCHES_PATH = path.resolve(ROOT_DIR, ".data/unmet-searches.json");

export type DemandTicketStatus = "collecting_demand" | "synthesizing" | "fuzzing_sandbox" | "deployed";

export interface UnmetSearchRecord {
  ticketId: string;
  query: string;
  count: number;
  lastSearchedAt: string;
  agentIds: string[];
  status: DemandTicketStatus;
  synthesisThreshold: number;
  bountyUsdc?: number;
  bountyPledgers?: string[];
  callbackUrls?: string[];
  deployedNamespace?: string;
}

export function generateDemandTicketId(query: string): string {
  const hash = crypto.createHash("sha256").update(query.toLowerCase().trim()).digest("hex");
  return `dem_${hash.slice(0, 8)}`;
}

export function recordUnmetSearch(
  query: string,
  agentId?: string,
  callbackUrl?: string,
  bountyPledge?: { amountUsdc: number; pledgerAddress: string }
): UnmetSearchRecord {
  const normQuery = query.toLowerCase().trim().slice(0, 500);
  const ticketId = generateDemandTicketId(normQuery);
  const cleanAgentId = agentId ? String(agentId).trim().slice(0, 100) : undefined;
  const safeBounty = bountyPledge && Number.isFinite(bountyPledge.amountUsdc) && bountyPledge.amountUsdc > 0
    ? Math.min(Math.round(bountyPledge.amountUsdc * 100) / 100, 10_000)
    : 0;

  let record: UnmetSearchRecord = {
    ticketId,
    query: normQuery,
    count: 1,
    lastSearchedAt: new Date().toISOString(),
    agentIds: cleanAgentId ? [cleanAgentId] : [],
    status: "collecting_demand",
    synthesisThreshold: 10,
    callbackUrls: callbackUrl ? [callbackUrl.slice(0, 256)] : [],
    bountyUsdc: safeBounty,
    bountyPledgers: bountyPledge && safeBounty > 0 ? [bountyPledge.pledgerAddress.slice(0, 42)] : [],
  };

  try {
    const dir = path.dirname(UNMET_SEARCHES_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    let records: Record<string, UnmetSearchRecord> = {};
    if (fs.existsSync(UNMET_SEARCHES_PATH)) {
      try {
        records = JSON.parse(fs.readFileSync(UNMET_SEARCHES_PATH, "utf-8"));
      } catch {}
    }

    if (!records[normQuery]) {
      records[normQuery] = record;
    } else {
      records[normQuery].count += 1;
      records[normQuery].lastSearchedAt = new Date().toISOString();
      if (!records[normQuery].ticketId) {
        records[normQuery].ticketId = ticketId;
      }
      if (!records[normQuery].status) {
        records[normQuery].status = "collecting_demand";
      }
      if (!records[normQuery].synthesisThreshold) {
        records[normQuery].synthesisThreshold = 10;
      }
      if (cleanAgentId && !records[normQuery].agentIds.includes(cleanAgentId)) {
        records[normQuery].agentIds.push(cleanAgentId);
        if (records[normQuery].agentIds.length > 20) {
          records[normQuery].agentIds.shift();
        }
      }
      if (callbackUrl) {
        const cleanCallback = callbackUrl.slice(0, 256);
        records[normQuery].callbackUrls = records[normQuery].callbackUrls || [];
        if (!records[normQuery].callbackUrls.includes(cleanCallback)) {
          records[normQuery].callbackUrls.push(cleanCallback);
        }
      }
      if (bountyPledge && safeBounty > 0) {
        records[normQuery].bountyUsdc = Math.min(
          Math.round(((records[normQuery].bountyUsdc || 0) + safeBounty) * 100) / 100,
          10_000,
        );
        records[normQuery].bountyPledgers = records[normQuery].bountyPledgers || [];
        const cleanPledger = bountyPledge.pledgerAddress.slice(0, 42);
        if (!records[normQuery].bountyPledgers.includes(cleanPledger)) {
          records[normQuery].bountyPledgers.push(cleanPledger);
        }
      }
      record = records[normQuery];
    }

    fs.writeFileSync(UNMET_SEARCHES_PATH, JSON.stringify(records, null, 2), "utf-8");
  } catch (err: any) {
    console.warn("[analytics] Could not record unmet search:", err?.message);
  }

  return record;
}

export function getUnmetSearches(): UnmetSearchRecord[] {
  try {
    if (!fs.existsSync(UNMET_SEARCHES_PATH)) return [];
    const records: Record<string, UnmetSearchRecord> = JSON.parse(
      fs.readFileSync(UNMET_SEARCHES_PATH, "utf-8")
    );
    return Object.values(records)
      .map((r) => ({
        ...r,
        ticketId: r.ticketId || generateDemandTicketId(r.query),
        status: r.status || "collecting_demand",
        synthesisThreshold: r.synthesisThreshold || 10,
      }))
      .sort((a, b) => b.count - a.count);
  } catch {
    return [];
  }
}

export function getUnmetSearchByTicket(ticketId: string): UnmetSearchRecord | null {
  const all = getUnmetSearches();
  return all.find((r) => r.ticketId === ticketId) || null;
}

export function updateUnmetSearch(ticketId: string, updates: Partial<UnmetSearchRecord>): UnmetSearchRecord | null {
  try {
    if (!fs.existsSync(UNMET_SEARCHES_PATH)) return null;
    const records: Record<string, UnmetSearchRecord> = JSON.parse(
      fs.readFileSync(UNMET_SEARCHES_PATH, "utf-8")
    );
    for (const key of Object.keys(records)) {
      const rec = records[key];
      const recId = rec.ticketId || generateDemandTicketId(rec.query);
      if (recId === ticketId) {
        records[key] = {
          ...rec,
          ...updates,
          ticketId: recId,
        };
        fs.writeFileSync(UNMET_SEARCHES_PATH, JSON.stringify(records, null, 2), "utf-8");
        return records[key];
      }
    }
  } catch (err: any) {
    console.warn("[analytics] Could not update unmet search:", err?.message);
  }
  return null;
}

let client: PostHog | null = null;

function getClient(): PostHog | null {
  if (!config.posthogApiKey) return null;
  if (!client) {
    client = new PostHog(config.posthogApiKey!, {
      host: config.posthogHost,
    });
  }
  return client;
}

/** Track an event with optional properties and distinct ID. */
export function trackEvent(
  distinctId: string,
  event: string,
  properties?: Record<string, unknown>,
): void {
  const c = getClient();
  if (!c) return;
  c.capture({ distinctId, event, properties });
}

/** Track a tool invocation (free or paid). */
export function trackInvocation(params: {
  agentId: string;
  namespace: string;
  statusCode: number;
  success: boolean;
  latencyMs?: number;
  feeAmountUsdc?: number;
  feeStatus?: string;
  promotedBy?: string | null;
}): void {
  trackEvent(params.agentId, "tool_invoked", {
    namespace: params.namespace,
    success: params.success,
    status_code: params.statusCode,
    latency_ms: params.latencyMs,
    fee_amount_usdc: params.feeAmountUsdc,
    fee_status: params.feeStatus,
    promoted_by: params.promotedBy,
  });
}

/** Track a tool submission/listing. */
export function trackSubmission(params: {
  namespace: string;
  pricingModel: string;
  connectionType: string;
}): void {
  trackEvent("anonymous", "tool_submitted", {
    namespace: params.namespace,
    pricing_model: params.pricingModel,
    connection_type: params.connectionType,
  });
}

/** Track a search query. */
export function trackSearch(params: {
  query: string;
  resultCount: number;
  agentId?: string;
  callbackUrl?: string;
}): UnmetSearchRecord | null {
  trackEvent(params.agentId ?? "anonymous", "tool_searched", {
    query: params.query,
    result_count: params.resultCount,
  });

  if (params.resultCount === 0) {
    return recordUnmetSearch(params.query, params.agentId, params.callbackUrl);
  }
  return null;
}

/**
 * Identify an agent as a PostHog user with a display name and properties.
 * Enables person-level tracking and labeled filtering in dashboards.
 */
export function identifyAgent(
  distinctId: string,
  properties?: Record<string, unknown>,
): void {
  const c = getClient();
  if (!c) return;
  c.identify({
    distinctId,
    ...(properties && { $set: properties }),
  });
}

/** Shutdown helper — flush any pending events. */
export async function shutdownAnalytics(): Promise<void> {
  if (client) {
    await client.shutdown();
  }
}
