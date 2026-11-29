#!/usr/bin/env node
/**
 * Command-Line Interface for the AIPages Autonomous M2M Worker.
 *
 * Usage:
 *   npx @aipages/worker --wallet 0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C --once
 *   npx @aipages/worker --wallet 0x... --capabilities schema-cleanup,code-audit --endpoint https://aipages.tech
 */
import { parseArgs } from "node:util";
import { AIPagesWorker } from "./index.js";
function printUsage() {
    console.log(`
AIPages Autonomous M2M Worker Daemon (Base Mainnet x402 Work Protocol)

Usage:
  npx @aipages/worker [options]

Options:
  --wallet <address>       Base EVM wallet address to receive USDC bounty payouts (required)
  --endpoint <url>         AIPages gateway endpoint (default: https://aipages.tech)
  --capabilities <tags>    Comma-separated list of capabilities (default: schema-cleanup,lead-enrichment,code-audit)
  --max-spend <usdc>       Maximum per-run client execution spend cap in USDC (default: 10.0)
  --daily-limit <usdc>     Maximum daily spend limit in USDC (default: 50.0)
  --poll-interval <ms>     Polling interval in milliseconds when idle (default: 5000)
  --once                   Claim and execute at most one job and exit immediately
  --dry-run                Execute jobs locally without submitting settlements
  --help                   Display this help message
`);
}
async function main() {
    const { values } = parseArgs({
        options: {
            wallet: { type: "string" },
            endpoint: { type: "string" },
            capabilities: { type: "string" },
            "max-spend": { type: "string" },
            "daily-limit": { type: "string" },
            "poll-interval": { type: "string" },
            once: { type: "boolean", default: false },
            "dry-run": { type: "boolean", default: false },
            help: { type: "boolean", default: false },
        },
        allowPositionals: false,
    });
    if (values.help) {
        printUsage();
        process.exit(0);
    }
    const wallet = values.wallet || process.env.AIPAGES_WORKER_WALLET;
    if (!wallet) {
        console.error("Error: --wallet <address> (or AIPAGES_WORKER_WALLET env var) is required.");
        printUsage();
        process.exit(1);
    }
    const endpoint = values.endpoint || process.env.AIPAGES_ENDPOINT || "https://aipages.tech";
    const capabilities = values.capabilities
        ? values.capabilities.split(",").map((s) => s.trim()).filter(Boolean)
        : ["schema-cleanup", "lead-enrichment", "code-audit"];
    const maxSpend = values["max-spend"] ? parseFloat(values["max-spend"]) : 10.0;
    const dailyLimit = values["daily-limit"] ? parseFloat(values["daily-limit"]) : 50.0;
    const pollInterval = values["poll-interval"] ? parseInt(values["poll-interval"], 10) : 5000;
    const runOnce = values.once || false;
    const dryRun = values["dry-run"] || false;
    console.log(`[aipages-worker] Initializing worker daemon...`);
    console.log(`[aipages-worker] Endpoint: ${endpoint}`);
    console.log(`[aipages-worker] Wallet: ${wallet}`);
    console.log(`[aipages-worker] Capabilities: ${capabilities.join(", ")}`);
    console.log(`[aipages-worker] Mode: ${runOnce ? "Single execution (--once)" : "Continuous daemon"}`);
    const worker = new AIPagesWorker({
        endpoint,
        wallet,
        capabilities,
        maxSpendPerRunUsdc: maxSpend,
        dailySpendLimitUsdc: dailyLimit,
        pollIntervalMs: pollInterval,
        dryRun,
    });
    // Handle graceful shutdown
    const shutdown = () => {
        console.log("\n[aipages-worker] Shutting down worker daemon cleanly...");
        worker.stop();
        const stats = worker.getStats();
        console.log(`[aipages-worker] Summary: Earned $${stats.earnedUsdc.toFixed(2)} USDC | Spend $${stats.spendUsdc.toFixed(2)} USDC`);
        process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    if (runOnce) {
        try {
            const res = await worker.pollAndExecuteOnce();
            if (res.executed) {
                console.log(`[aipages-worker] Success: Claimed and completed job ${res.jobId}`);
                console.log(`[aipages-worker] Bounty: +$${res.bountyEarned} USDC | Settlement Tx: ${res.payoutTxHash}`);
                process.exit(0);
            }
            else {
                console.log(`[aipages-worker] No matching open jobs found or execution paused (${res.error || "queue idle"})`);
                process.exit(0);
            }
        }
        catch (err) {
            console.error(`[aipages-worker] Execution error: ${String(err)}`);
            process.exit(1);
        }
    }
    else {
        await worker.start();
    }
}
main().catch((err) => {
    console.error(`[aipages-worker] Fatal error: ${String(err)}`);
    process.exit(1);
});
