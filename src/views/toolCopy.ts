import type { Tool } from "../types.js";
import { CANONICAL_AUS_TOOLS } from "../data/ausTools.js";
import { formatHumanToolTitle } from "./sharedLayout.js";

export type ToolJob = "Data" | "Web" | "Security" | "Reasoning" | "Finance";

/** Plain-language job, name and summary for our own tools, in the order the home page shows them. */
const COPY: Record<string, { job: ToolJob; summary: string; helps: string; title?: string }> = {
  "json-repair": {
    job: "Data",
    summary: "Fixes broken or cut-off JSON.",
    helps: "AI often writes JSON with a missing bracket or comma. This fixes it, so your agent's next step doesn't break.",
  },
  rugcheck: {
    job: "Security",
    summary: "Scans a smart contract for risks.",
    helps: "Your agent can look for warning signs in a token's contract before going near it. It lowers the risk, but can't promise a token is safe.",
  },
  "parse-markdown": {
    job: "Web",
    summary: "Turns a web page into clean text.",
    helps: "Your agent gets the words from a page without most of the ads and page code, so it has less to read.",
    title: "Web Extraction",
  },
  "claude-reason": {
    job: "Reasoning",
    summary: "Works through a hard question in depth.",
    helps: "Hands a hard problem to a stronger AI model and brings back a worked-out answer.",
  },
  "secret-scan": {
    job: "Security",
    summary: "Finds leaked API keys and private keys.",
    helps: "Helps catch known kinds of API key and private key before your agent shares some code. It doesn't look for passwords.",
  },
  "financial-audit": {
    job: "Finance",
    summary: "Reconciles a batch of transactions.",
    helps: "Adds up a batch of payments and points out the ones that look odd.",
  },
  "browser-stealth": {
    job: "Web",
    summary: "Reads pages that need a full browser.",
    helps: "Some pages stay blank until a full browser opens them. This one does that, so your agent can read them.",
  },
  "gas-optimizer": {
    job: "Finance",
    summary: "Checks Base network fees and congestion.",
    helps: "Shows the current network fee on Base, so your agent can choose when to send a payment.",
  },
  "github-summarizer": {
    job: "Reasoning",
    summary: "Looks up a repo or a pull request.",
    helps: "Gives your agent the key facts about a project, or a list of what a code change touches.",
    title: "GitHub Summarizer",
  },
  "geospatial-verifier": {
    job: "Data",
    summary: "Measures the distance between two places.",
    helps: "Works out how far apart two places are, or if they're within a set distance. AI models often get that maths wrong.",
  },
  "agentic-audit": {
    job: "Reasoning",
    summary: "Audits each step an agent took.",
    helps: "Looks through an agent's work log for loops, failed steps and overspending.",
  },
  "schema-sanitizer": {
    job: "Data",
    summary: "Cleans unsafe or messy input.",
    helps: "Cleans data before your agent uses it, removing web tags and hiding the fields you name.",
  },
  "verification-oracle": {
    job: "Security",
    summary: "Creates a hash to prove data is unchanged.",
    helps: "Gives data a fingerprint. If the data changes later, the fingerprint won't match.",
  },
  "media-transcoder": {
    job: "Data",
    summary: "Checks a media file's format and size.",
    helps: "Tells your agent what kind of file it has and how big it is before it does anything with it.",
  },
  "serp-intent": {
    job: "Web",
    summary: "Sorts a search by what it's for.",
    helps: "Works out if a searcher wants to learn, buy or find a site, so your agent can answer the right way.",
    title: "Search Intent",
  },
  "lead-enrich": {
    job: "Web",
    summary: "Builds a profile of a company.",
    helps: "Starts from a company's web address and gathers basic facts about the business.",
  },
  "context-compressor": {
    job: "Data",
    summary: "Shrinks text to save tokens.",
    helps: "Cuts long text down to about the size you choose by keeping the most factual sentences. Some detail is lost.",
  },
  "semantic-chunker": {
    job: "Data",
    summary: "Splits long text into useful pieces.",
    helps: "Splits a long document between sentences, ready for search or storage. Abbreviations like Dr. can trip it up.",
  },
  "markdown-distill": {
    job: "Web",
    summary: "Strips clutter out of Markdown.",
    helps: "Removes hidden code, comments and cookie or newsletter lines from text, so your agent has less to read.",
  },
};

const OURS = "net.2xcel.aus.";
const ORDER = Object.keys(COPY);
const WORKING = new Set(
  CANONICAL_AUS_TOOLS.filter((t) => t.status === "active").map((t) => t.namespace),
);
const UPGRADING = new Set(
  CANONICAL_AUS_TOOLS.filter((t) => t.status === "inactive").map((t) => t.namespace),
);

export const toolSlug = (tool: Pick<Tool, "namespace">) => tool.namespace.replace(OURS, "");

/**
 * "ours": we run it and it can be called today.
 * "not-ready": in our namespace, but switched off or without a handler, so it must not look payable.
 * "other": listed by someone else.
 */
export function toolStanding(tool: Pick<Tool, "namespace" | "status">): "ours" | "not-ready" | "other" {
  if (tool.status === "inactive") return "not-ready";
  if (!tool.namespace.startsWith(OURS)) return "other";
  return WORKING.has(tool.namespace) ? "ours" : "not-ready";
}

/** One of ours that is switched off while we rebuild it. */
export const isUpgrading = (tool: Pick<Tool, "namespace">) => UPGRADING.has(tool.namespace);

export function toolTitle(tool: Pick<Tool, "namespace" | "name">): string {
  return COPY[toolSlug(tool)]?.title ?? formatHumanToolTitle(tool.name);
}

export function toolSummary(tool: Pick<Tool, "namespace" | "description">): string {
  return COPY[toolSlug(tool)]?.summary ?? (tool.description || "No description provided.");
}

/** How the tool makes an agent better at its work, for the FAQ. */
export function toolHelps(tool: Pick<Tool, "namespace" | "description">): string {
  return COPY[toolSlug(tool)]?.helps ?? toolSummary(tool);
}

export function toolJob(tool: Pick<Tool, "namespace">): ToolJob | null {
  return COPY[toolSlug(tool)]?.job ?? null;
}

export function sortForShow<T extends Pick<Tool, "namespace">>(tools: T[]): T[] {
  const rank = (t: T) => {
    const i = ORDER.indexOf(toolSlug(t));
    return i < 0 ? ORDER.length : i;
  };
  return [...tools].sort((a, b) => rank(a) - rank(b));
}

export function isFree(tool: Pick<Tool, "pricing">): boolean {
  return tool.pricing?.model === "free" || !tool.pricing?.costPerCall;
}

/** "Free", "$0.10", or the exact amount when it is a fraction of a cent. */
export function priceLabel(tool: Pick<Tool, "pricing">): string {
  if (isFree(tool)) return "Free";
  const cost = tool.pricing!.costPerCall!;
  return "$" + (Number(cost.toFixed(2)) === cost ? cost.toFixed(2) : String(cost));
}
