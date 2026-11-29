import { x402Client, wrapFetchWithPayment, x402HTTPClient } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";

dotenv.config();

async function main() {
  console.log("================================================================");
  console.log("  Executing Ontario Protocol list-service via x402 on Base");
  console.log("================================================================");

  const rawKey = process.env.X402_PRIVATE_KEY;
  if (!rawKey) {
    throw new Error("Missing X402_PRIVATE_KEY in environment");
  }
  const formattedKey = (rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`) as `0x${string}`;
  const signer = privateKeyToAccount(formattedKey);

  console.log(`Payer Signer Address: ${signer.address}`);

  const client = new x402Client();
  registerExactEvmScheme(client, { signer });
  const fetchWithPayment = wrapFetchWithPayment(fetch, client);

  const payload = {
    name: "AIPages AUS Browser Stealth Scraper",
    description: "Headless anti-bot cloud extraction for autonomous AI agents with clean Markdown extraction.",
    endpoint: "https://aipages.tech/api/invoke/net.2xcel.aus.browser-stealth",
    price_usdc: "0.15",
    buyer_query: "stealth web scraper anti-bot bypass clean markdown extraction",
    category: "tools",
    owner_url: "https://aipages.tech",
    mcp_remote_url: "https://aipages.tech/mcp.json",
    x402_manifest_url: "https://aipages.tech/.well-known/x402.json",
    tags: ["web-scraping", "stealth-browser", "markdown-extraction", "anti-bot", "agent-tools"]
  };

  console.log("\nPayload to submit:");
  console.log(JSON.stringify(payload, null, 2));

  console.log("\nInitiating paid fetch with x402 settlement (0.75 USDC on Base)...");
  const response = await fetchWithPayment("https://ontarioprotocol.com/api/x402/list-service", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "AIPages-Agent/1.0"
    },
    body: JSON.stringify(payload)
  });

  console.log(`\nResponse Status: ${response.status} ${response.statusText}`);
  const headersObj = Object.fromEntries(response.headers.entries());
  console.log("Response Headers:", headersObj);

  const text = await response.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  console.log("\nResponse Body:");
  console.log(JSON.stringify(data, null, 2));

  const httpClient = new x402HTTPClient(client);
  const paymentSettle = httpClient.getPaymentSettleResponse((h) => response.headers.get(h));
  console.log("\nPayment Settle Header Evidence:", paymentSettle);

  // Write evidence record
  const resultRecord = {
    timestamp: new Date().toISOString(),
    status: response.status,
    statusText: response.statusText,
    paymentSettle,
    headers: headersObj,
    data
  };

  const dataDir = path.join(process.cwd(), ".data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const outPath = path.join(dataDir, "ontario-listing-confirmation.json");
  fs.writeFileSync(outPath, JSON.stringify(resultRecord, null, 2), "utf8");
  console.log(`\nSaved confirmation record to: ${outPath}`);
}

main().catch((err) => {
  console.error("Execution failed:", err);
  process.exit(1);
});
