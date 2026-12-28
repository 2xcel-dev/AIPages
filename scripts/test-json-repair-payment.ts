/**
 * Single-endpoint live x402 test for net.2xcel.aus.json-repair (scripts/test-json-repair-payment.ts).
 *
 * Pays one live call (about $0.02 USDC on Base Mainnet) with a dedicated test wallet, to verify
 * the Coinbase CDP facilitator accepts this server's signed requests end to end.
 *
 * Requires TEST_BUYER_PRIVATE_KEY in the environment (a funded test wallet, never a main wallet).
 * Usage: npx tsx scripts/test-json-repair-payment.ts [--endpoint=https://aipages.tech]
 */
import { randomBytes } from "node:crypto";
import { privateKeyToAccount } from "viem/accounts";

const endpoint = (process.argv.find((a) => a.startsWith("--endpoint="))?.split("=")[1] ?? "https://aipages.tech").replace(/\/+$/, "");
const toolUrl = `${endpoint}/tool/net.2xcel.aus.json-repair`;
const body = JSON.stringify({ json_string: "{a:1,}" });

const pk = process.env.TEST_BUYER_PRIVATE_KEY as `0x${string}` | undefined;
if (!pk) {
  console.error("TEST_BUYER_PRIVATE_KEY is not set. Set it in your shell, then re-run.");
  process.exit(1);
}

async function main(): Promise<void> {
  // 1. Get the 402 challenge.
  const challenge = await fetch(toolUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body });
  console.log(`challenge HTTP ${challenge.status}`);
  if (challenge.status !== 402) throw new Error("expected HTTP 402 challenge");
  const reqHeader = challenge.headers.get("payment-required");
  if (!reqHeader) throw new Error("missing PAYMENT-REQUIRED header");
  const reqs = JSON.parse(Buffer.from(reqHeader, "base64").toString("utf8"));
  const accept = reqs.accepts?.[0];
  if (!accept || accept.network !== "eip155:8453") throw new Error("challenge is not Base Mainnet");

  // 2. Sign an EIP-3009 TransferWithAuthorization for the quoted amount.
  const account = privateKeyToAccount(pk);
  // Use the server's clock (Date header), so a skewed local PC clock cannot make the payment look not-yet-valid.
  const serverDate = challenge.headers.get("date");
  if (!serverDate) throw new Error("challenge response has no Date header to time the payment against");
  const now = Math.floor(new Date(serverDate).getTime() / 1000);
  const authorization = {
    from: account.address,
    to: accept.payTo,
    value: BigInt(accept.amount),
    validAfter: BigInt(now - 60),
    validBefore: BigInt(now + Number(accept.maxTimeoutSeconds ?? 60)),
    nonce: `0x${randomBytes(32).toString("hex")}` as `0x${string}`,
  };
  const signature = await account.signTypedData({
    domain: {
      name: accept.extra?.name ?? "USD Coin",
      version: accept.extra?.version ?? "2",
      chainId: 8453,
      verifyingContract: accept.asset as `0x${string}`,
    },
    types: {
      TransferWithAuthorization: [
        { name: "from", type: "address" },
        { name: "to", type: "address" },
        { name: "value", type: "uint256" },
        { name: "validAfter", type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce", type: "bytes32" },
      ],
    },
    primaryType: "TransferWithAuthorization",
    message: authorization,
  });

  const paymentPayload = {
    x402Version: 2,
    accepted: accept,
    payload: {
      signature,
      authorization: {
        from: authorization.from,
        to: authorization.to,
        value: authorization.value.toString(),
        validAfter: authorization.validAfter.toString(),
        validBefore: authorization.validBefore.toString(),
        nonce: authorization.nonce,
      },
    },
  };

  // 3. Retry with the payment signature.
  const paid = await fetch(toolUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "PAYMENT-SIGNATURE": Buffer.from(JSON.stringify(paymentPayload)).toString("base64"),
    },
    body,
  });
  const settled = paid.headers.get("x-payment-settled");
  const text = await paid.text();
  console.log(`paid HTTP ${paid.status}`);
  console.log(`X-Payment-Settled: ${settled}`);
  console.log(`body: ${text.slice(0, 300)}`);
  if (paid.status !== 200 || settled !== "true") process.exit(2);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
