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
export declare function generateDemandTicketId(query: string): string;
export declare function recordUnmetSearch(query: string, agentId?: string, callbackUrl?: string, bountyPledge?: {
    amountUsdc: number;
    pledgerAddress: string;
}): UnmetSearchRecord;
export declare function getUnmetSearches(): UnmetSearchRecord[];
export declare function getUnmetSearchByTicket(ticketId: string): UnmetSearchRecord | null;
export declare function updateUnmetSearch(ticketId: string, updates: Partial<UnmetSearchRecord>): UnmetSearchRecord | null;
/** Track an event with optional properties and distinct ID. */
export declare function trackEvent(distinctId: string, event: string, properties?: Record<string, unknown>): void;
/** Track a tool invocation (free or paid). */
export declare function trackInvocation(params: {
    agentId: string;
    namespace: string;
    statusCode: number;
    success: boolean;
    latencyMs?: number;
    feeAmountUsdc?: number;
    feeStatus?: string;
    promotedBy?: string | null;
}): void;
/** Track a tool submission/listing. */
export declare function trackSubmission(params: {
    namespace: string;
    pricingModel: string;
    connectionType: string;
}): void;
/** Track a search query. */
export declare function trackSearch(params: {
    query: string;
    resultCount: number;
    agentId?: string;
    callbackUrl?: string;
}): UnmetSearchRecord | null;
/**
 * Identify an agent as a PostHog user with a display name and properties.
 * Enables person-level tracking and labeled filtering in dashboards.
 */
export declare function identifyAgent(distinctId: string, properties?: Record<string, unknown>): void;
/** Shutdown helper — flush any pending events. */
export declare function shutdownAnalytics(): Promise<void>;
//# sourceMappingURL=analytics.d.ts.map