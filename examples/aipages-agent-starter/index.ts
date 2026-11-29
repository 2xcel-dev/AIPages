/**
 * AIPages Agent Starter Kit
 *
 * Demonstrates:
 * 1. Semantic 3072-dim vector search over verified agent tools
 * 2. Zero-friction sandbox tool invocation (test mode)
 * 3. Autonomous M2M worker daemon claiming tasks on Base Mainnet
 */

import { AIPagesWorker } from "../../packages/aipages-worker/src/index.js";

const AIPAGES_BASE_URL = process.env.AIPAGES_ENDPOINT || "https://aipages.tech";
const WALLET_ADDRESS = process.env.BASE_WALLET_ADDRESS || "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C";

/**
 * Step 1: Semantic vector tool discovery
 */
async function searchTools(intent: string) {
  console.log(`[starter] Querying AIPages vector index for: "${intent}"...`);
  const res = await fetch(`${AIPAGES_BASE_URL}/search?q=${encodeURIComponent(intent)}&limit=3`, {
    headers: {
      "Accept": "application/json",
      "x-agent-id": "agent-starter-demo",
    },
  });

  if (!res.ok) {
    throw new Error(`Search failed: HTTP ${res.status}`);
  }

  const data = await res.json() as { count: number; results: Array<{ name: string; namespace: string; description: string }> };
  console.log(`[starter] Found ${data.count} matching tool(s):`);
  for (const tool of data.results) {
    console.log(`  - ${tool.name} (${tool.namespace}): ${tool.description}`);
  }
  return data;
}

/**
 * Step 2: Zero-friction sandbox tool invocation
 */
async function invokeSandboxTool(namespace: string, payload: Record<string, unknown>) {
  console.log(`[starter] Testing tool '${namespace}' in sandbox test mode...`);
  const res = await fetch(`${AIPAGES_BASE_URL}/tool/${namespace}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-playground-test": "true", // Free sandbox test bypass
      "x-agent-id": "agent-starter-demo",
    },
    body: JSON.stringify(payload),
  });

  const body = await res.json();
  console.log(`[starter] Invocation status: HTTP ${res.status}`);
  console.log("[starter] Result payload:", JSON.stringify(body, null, 2));
  return body;
}

/**
 * Step 3: Run autonomous worker node to claim and fulfill M2M bounties
 */
async function runWorkerDaemon() {
  console.log(`[starter] Initializing autonomous worker node for wallet: ${WALLET_ADDRESS}`);
  const worker = new AIPagesWorker({
    endpoint: AIPAGES_BASE_URL,
    wallet: WALLET_ADDRESS,
    capabilities: ["schema-cleanup", "lead-enrichment", "code-audit"],
    maxSpendPerRunUsdc: 5.0,
    dailySpendLimitUsdc: 25.0,
    pollIntervalMs: 5000,
  });

  console.log("[starter] Polling open micro-tasks on Base Mainnet...");
  const result = await worker.pollAndExecuteOnce();
  if (result.executed) {
    console.log(`[starter] Success: Executed job ${result.jobId}`);
    console.log(`[starter] Bounty earned: +$${result.bountyEarned} USDC`);
    console.log(`[starter] Settlement Tx: ${result.payoutTxHash}`);
  } else {
    console.log(`[starter] Worker cycle idle: ${result.error || "No matching open jobs right now."}`);
  }
}

async function main() {
  const args = process.argv.slice(2);

  if (args.includes("--search")) {
    await searchTools("sanitize untrusted json and remove xss");
    return;
  }

  if (args.includes("--worker")) {
    await runWorkerDaemon();
    return;
  }

  console.log("=== AIPages Autonomous Agent Starter Kit ===");
  console.log("1. Discovering tools by natural language intent...");
  await searchTools("sanitize untrusted json and remove xss");

  console.log("\n2. Executing first-party tool in test mode...");
  await invokeSandboxTool("net.2xcel.aus.schema-sanitizer", {
    data: { raw: "<b>Clean Me</b><script>alert(1)</script>" },
  });

  console.log("\n3. Testing autonomous worker claim cycle...");
  await runWorkerDaemon();

  console.log("\n=== Complete. Ready for deployment ===");
}

main().catch((err) => {
  console.error("[starter] Error:", err.message);
  process.exit(1);
});
