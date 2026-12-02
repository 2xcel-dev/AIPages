/**
 * Live Base Mainnet Gas Routing & EIP-1559 Fee Engine
 *
 * Queries live Base Mainnet RPC (`eth_getBlockByNumber`, `eth_maxPriorityFeePerGas`)
 * and live ETH-USD spot pricing. Fails loudly (503) if Base RPC is unreachable.
 */
import { createPublicClient, fallback, http, formatGwei } from "viem";
import { base } from "viem/chains";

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

function getBaseRpcClient() {
  const urls = [
    process.env.BASE_RPC_URL?.trim(),
    "https://mainnet.base.org",
    "https://base.llamarpc.com",
    "https://base-rpc.publicnode.com",
    "https://1rpc.io/base",
  ].filter((u): u is string => Boolean(u));

  return createPublicClient({
    chain: base,
    transport: fallback(urls.map((u) => http(u, { timeout: 6_000 }))),
  });
}

async function fetchLiveEthUsdPrice(): Promise<number | null> {
  try {
    const res = await fetch("https://api.coinbase.com/v2/prices/ETH-USD/spot", {
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: { amount?: string } };
    const parsed = Number.parseFloat(body?.data?.amount || "");
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export async function estimateOptimalGas(req: GasOptimizerRequest = {}): Promise<GasOptimizerResult> {
  const urgency: GasUrgency = req.urgency || "standard";
  const gasUnits = Math.max(1, Math.min(Number(req.estimatedGasUnits ?? 21_000) || 21_000, 30_000_000));
  const optimizedAt = new Date().toISOString();

  try {
    const client = getBaseRpcClient();
    const [block, priorityFeeWei, ethPriceUsd] = await Promise.all([
      client.getBlock({ blockTag: "latest" }),
      client.estimateMaxPriorityFeePerGas().catch(() => 1_000_000n),
      fetchLiveEthUsdPrice(),
    ]);

    const blockNumber = Number(block.number);
    const baseFeeWei = block.baseFeePerGas ?? 0n;
    const currentBaseFeeGwei = Number(formatGwei(baseFeeWei));
    const basePriorityGwei = Math.max(Number(formatGwei(priorityFeeWei)), 0.0001);

    let congestion: CongestionLevel = "low";
    if (currentBaseFeeGwei >= 0.5) congestion = "congested";
    else if (currentBaseFeeGwei >= 0.1) congestion = "elevated";
    else if (currentBaseFeeGwei >= 0.02) congestion = "normal";

    const buildTier = (
      urg: GasUrgency,
      priorityMultiplier: number,
      baseMultiplier: number,
      waitBlocks: number,
    ): GasFeeTier => {
      const priorityGwei = Number((basePriorityGwei * priorityMultiplier).toFixed(6));
      const maxFee = Number((currentBaseFeeGwei * baseMultiplier + priorityGwei).toFixed(6));
      const totalGwei = maxFee * gasUnits;
      const ethCost = totalGwei / 1e9;
      const usdCost = ethPriceUsd !== null ? `$${(ethCost * ethPriceUsd).toFixed(6)}` : "unavailable";

      return {
        urgency: urg,
        maxFeePerGasGwei: maxFee,
        maxPriorityFeePerGasGwei: priorityGwei,
        estimatedWaitBlocks: waitBlocks,
        estimatedCostEth: ethCost.toFixed(9),
        estimatedCostUsd: usdCost,
      };
    };

    const tiers: Record<GasUrgency, GasFeeTier> = {
      immediate: buildTier("immediate", 1.5, 1.35, 1),
      standard: buildTier("standard", 1.1, 1.15, 3),
      economy: buildTier("economy", 1.0, 1.02, 8),
    };

    return {
      success: true,
      network: "Base Mainnet",
      chainId: 8453,
      blockNumber,
      ethPriceUsd,
      currentBaseFeeGwei: Number(currentBaseFeeGwei.toFixed(6)),
      congestion,
      recommended: tiers[urgency] ?? tiers.standard,
      tiers,
      l1BlobFeeGwei: null,
      optimizedAt,
    };
  } catch (err: unknown) {
    return {
      success: false,
      statusCode: 503,
      network: "Base Mainnet",
      chainId: 8453,
      blockNumber: 0,
      ethPriceUsd: null,
      currentBaseFeeGwei: 0,
      congestion: "normal",
      l1BlobFeeGwei: null,
      optimizedAt,
      error: `Base RPC telemetry unavailable: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
