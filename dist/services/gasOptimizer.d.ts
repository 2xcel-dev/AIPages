export type GasUrgency = "immediate" | "standard" | "economy";
export type CongestionLevel = "low" | "normal" | "elevated" | "congested";
export interface GasOptimizerRequest {
    urgency?: GasUrgency;
    estimatedGasUnits?: number;
    includeL1DataFee?: boolean;
}
export interface GasFeeTier {
    urgency: GasUrgency;
    maxFeePerGasGwei: number;
    maxPriorityFeePerGasGwei: number;
    estimatedWaitBlocks: number;
    estimatedCostEth: string;
    estimatedCostUsd: string;
}
export interface GasOptimizerResult {
    success: boolean;
    statusCode?: number;
    network: string;
    chainId: number;
    blockNumber: number;
    ethPriceUsd: number | null;
    currentBaseFeeGwei: number;
    congestion: CongestionLevel;
    recommended?: GasFeeTier;
    tiers?: Record<GasUrgency, GasFeeTier>;
    l1BlobFeeGwei: number | null;
    optimizedAt: string;
    error?: string;
}
export declare function estimateOptimalGas(req?: GasOptimizerRequest): Promise<GasOptimizerResult>;
//# sourceMappingURL=gasOptimizer.d.ts.map