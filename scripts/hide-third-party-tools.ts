/**
 * Take third-party tools off the public directory without deleting their records.
 * Sets status to "rejected" (listings already filter rejected tools out) and records why.
 * Reversible: set status back to "pending" or "active" with the store's upsert.
 *
 * Dry run (default):  npx tsx scripts/hide-third-party-tools.ts
 * Apply:              npx tsx scripts/hide-third-party-tools.ts --apply
 */
import { createStore } from "../src/db.js";

const NAMESPACES = [
  "scraped.crewaiinc__crewai",
  "scraped.microsoft__agent-framework",
  "scraped.langchain-ai__langchain",
  "scraped.langchain-ai__langgraph",
  "scraped.firecrawl__firecrawl",
  "scraped.browserbase__browserbase",
  "scraped.browser-use__browser-use",
  "scraped.vercel-labs__agent-browser",
  "scraped.open-agent-tools__any-agent",
  "scraped.langchain-ai__deepagents",
  "listing.plumbdraft_cad_mcp",
];

const REASON = "Third-party listing removed from AIPages (no rights to resell or host). Record kept.";

async function main() {
  const apply = process.argv.includes("--apply");
  const store = await createStore();
  for (const ns of NAMESPACES) {
    const tool = await store.getByNamespace(ns);
    if (!tool) {
      console.log(`MISSING  ${ns}`);
      continue;
    }
    console.log(`${apply ? "HIDING " : "WOULD HIDE"} ${ns}  (status now: ${tool.status ?? "unset"})`);
    if (apply) {
      await store.upsert({ ...tool, status: "rejected", failureReason: REASON });
    }
  }
  console.log(apply ? "Done." : "Dry run only. Re-run with --apply to change the store.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
