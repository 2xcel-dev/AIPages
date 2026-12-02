export interface LeadEnrichRequest {
    domain: string;
    companyName?: string;
    includeTechStack?: boolean;
    includeKeyContacts?: boolean;
}
export interface KeyContactSummary {
    name: string;
    role: string;
    linkedinUrl?: string;
}
export interface FirmographicProfile {
    success: boolean;
    statusCode?: number;
    domain: string;
    name: string;
    description: string;
    httpStatus: number;
    dataSource: "live_http_inspection";
    technologiesDetected: string[];
    keyContacts?: KeyContactSummary[];
    serverHeaders: Record<string, string>;
    enrichedAt: string;
    error?: string;
}
export declare function enrichCompanyLead(req: LeadEnrichRequest): Promise<FirmographicProfile>;
//# sourceMappingURL=leadEnrich.d.ts.map