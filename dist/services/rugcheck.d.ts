export type ContractRiskLevel = "low" | "medium" | "high" | "critical";
export interface RugcheckRequest {
    contractAddress: string;
    chainId?: number;
    checkBytecodeOnly?: boolean;
}
export interface SecurityVulnerability {
    id: string;
    name: string;
    severity: ContractRiskLevel;
    description: string;
    detected: boolean;
}
export interface RugcheckResult {
    success: boolean;
    statusCode?: number;
    contractAddress: string;
    chainId: number;
    isContract: boolean;
    bytecodeSize: number;
    blockNumber: number;
    implementationAddress?: string | null;
    tokenName?: string | null;
    tokenSymbol?: string | null;
    dataSource: string;
    riskScore: number;
    riskLevel: ContractRiskLevel;
    isHoneypot: boolean;
    canMint: boolean;
    canBlacklist: boolean;
    isProxy: boolean;
    hasSelfDestruct: boolean;
    vulnerabilities: SecurityVulnerability[];
    summary: string;
    auditedAt: string;
    error?: string;
}
export declare function auditContractRisk(req: RugcheckRequest): Promise<RugcheckResult>;
//# sourceMappingURL=rugcheck.d.ts.map