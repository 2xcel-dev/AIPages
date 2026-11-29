export declare const NOTION_CONFIG: {
    hubPageId: string;
    hubPageUrl: string;
    liveRequestsDbId: string;
    demandBoardDbId: string;
    fleetHealthDbId: string;
    fleetDataSourceId: string;
    demandDataSourceId: string;
    requestsDataSourceId: string;
};
export interface SyncStats {
    timestamp: string;
    totalEvents: number;
    agentEvents: number;
    humanEvents: number;
    unmetDemandCount: number;
    totalBountiesUsdc: number;
    activeFleetCount: number;
    topDemandQueries: Array<{
        query: string;
        count: number;
        bountyUsdc: number;
        ticketId: string;
        status?: string;
    }>;
    recentAgentEvents: Array<{
        path: string;
        ip: string;
        userAgent: string;
        timestamp: string;
    }>;
}
export declare function aggregateBackendStats(): SyncStats;
//# sourceMappingURL=operations.d.ts.map