/**
 * Review tools the inspector held back.
 *
 * List held tools:  npx tsx scripts/review-listings.ts
 * Publish one:      npx tsx scripts/review-listings.ts approve listing.some_tool
 * Turn one down:    npx tsx scripts/review-listings.ts reject listing.some_tool
 *
 * A running site can keep serving its saved list for up to a minute afterwards.
 */
import { createStore } from "../src/db.js";

async function main() {
  const [action, namespace] = process.argv.slice(2);
  const store = await createStore();
  try {
    if (!action) {
      const held = await store.list({ status: "pending" });
      for (const t of held) {
        // JSON.stringify keeps a hostile name from sending control codes to the terminal.
        console.log(JSON.stringify({ namespace: t.namespace, name: t.name, why: t.failureReason, description: t.description, endpointUrl: t.endpointUrl, wallet: t.developer?.address }, null, 2));
      }
      console.log(`${held.length} held.`);
      return;
    }
    if (!["approve", "reject"].includes(action) || !namespace) throw new Error("Use: approve <namespace> or reject <namespace>");
    const tool = await store.getByNamespace(namespace);
    if (tool?.status !== "pending") throw new Error(`${namespace} is not being held.`);
    await store.upsert({
      ...tool,
      status: action === "approve" ? "active" : "rejected",
      failureReason: action === "approve" ? null : tool.failureReason,
      updatedAt: new Date(),
    });
    console.log(`${namespace}: ${action === "approve" ? "published" : "rejected"}.`);
  } finally {
    await store.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
