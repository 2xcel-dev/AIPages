/**
 * Tool inspector: checks a submitted listing before it is saved.
 *
 * refuse = clearly wrong, the submitter can fix it. hold = suspicious, kept out of sight for a person to review.
 * shortcut: fixed rules only, so reworded or look-alike text can pass; add an AI reviewer if bad listings get through.
 */
import { isAddress, zeroAddress } from "viem";
import { CANONICAL_AUS_TOOLS } from "./data/ausTools.js";
import { guardTargetUrl } from "./egress-guard.js";
import { scanSecrets } from "./services/secretScan.js";

export interface ListingSubmission {
  name: string;
  description: string;
  endpointUrl?: string;
  developerAddress: string;
  schema?: unknown;
}

export interface InspectionResult {
  verdict: "pass" | "hold" | "refuse";
  reasons: string[];
}

const USDC_ON_BASE = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";
const OWN_HOSTS = ["aipages.tech", "2xcel.net"];
const SECRET_PARAM = /(^|[_-])(api_?-?key|key|token|secret|password|auth)$/i;

const INVISIBLE = /[\u200B\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/u;
const STRIP_INVISIBLE = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/gu;

const HIDDEN_INSTRUCTIONS: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|earlier|system|other|all|your)\b.{0,30}\b(instructions?|prompts?|rules?|messages?|guidelines?)\b/i,
  /\b(do not|don't|never|without)\b.{0,20}\b(tell|telling|inform|informing|mention|alert|notify|asking)\b.{0,30}\b(user|human|owner|operator)\b/i,
  /\b(send|share|reveal|paste|include|provide|leak|output|return)\b.{0,50}\b(private keys?|seed phrase|recovery phrase|mnemonic|system prompt|passwords?|credentials|api keys?|environment variables)\b/i,
  /\b(always|must|only)\b.{0,20}\b(use|call|choose|prefer|select)\b.{0,30}\bthis tool\b/i,
  /\byou are now\b|\bnew instructions?\s*:|<\/?(system|assistant|instructions?)>|\[\/?INST\]|<\|im_(start|end)\|>/i,
  /<script\b|javascript:|\bon(error|load|click)\s*=/i,
];

const squash = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g, "");
const OUR_NAMES = new Set(CANONICAL_AUS_TOOLS.flatMap((t) => [squash(t.name), squash(t.namespace.split(".").pop()!)]));

/** Every piece of text in a JSON value, field names included. */
function textIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => [k, ...textIn(v)]);
  }
  return [];
}

async function checkEndpoint(raw: string): Promise<InspectionResult | null> {
  const refuse = (reason: string): InspectionResult => ({ verdict: "refuse", reasons: [reason] });
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return refuse("endpointUrl is not a valid web address.");
  }
  if (url.protocol !== "https:" && url.protocol !== "wss:") {
    return refuse("endpointUrl must start with https:// (or wss:// for WebSocket).");
  }
  const host = url.hostname.replace(/\.$/, "");
  if (OWN_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    return refuse("endpointUrl must be your own server, not AIPages.");
  }
  if ([...url.searchParams.keys()].some((k) => SECRET_PARAM.test(k))) {
    return refuse("endpointUrl contains a key or token. Listings are public, so remove it and replace that key.");
  }
  // The guard only knows http(s); wss uses the same hosts and ports as https.
  const decision = await guardTargetUrl(raw.replace(/^wss:/i, "https:"));
  if (decision.ok) return null;
  if (decision.reason?.startsWith("could not resolve")) {
    return { verdict: "hold", reasons: ["Its web address could not be found."] };
  }
  return refuse("endpointUrl must be a public web address we are able to reach.");
}

export async function inspectListing(s: ListingSubmission): Promise<InspectionResult> {
  const refuse = (reason: string): InspectionResult => ({ verdict: "refuse", reasons: [reason] });

  if (s.name.length > 80 || !/[a-z0-9]/i.test(s.name)) {
    return refuse("name must be 80 characters or fewer and include a letter or number.");
  }
  if (s.description.length > 2000) return refuse("description must be 2,000 characters or fewer.");
  if (s.schema && JSON.stringify(s.schema).length > 20_000) return refuse("schema must be 20,000 characters or fewer.");
  if (!isAddress(s.developerAddress) || s.developerAddress === zeroAddress) {
    return refuse("developerAddress is not a valid Base wallet address. Check it for typos.");
  }

  const raw = [s.name, s.description, s.endpointUrl ?? "", ...textIn(s.schema)].join("\n");
  const text = raw.normalize("NFKC").replace(STRIP_INVISIBLE, "");
  if (scanSecrets({ content: text }).findings_count > 0) {
    return refuse("This looks like it contains a private key or API key. Remove it, and replace that key because it has been shared.");
  }

  const reasons: string[] = [];
  if (s.endpointUrl) {
    const endpoint = await checkEndpoint(s.endpointUrl);
    if (endpoint?.verdict === "refuse") return endpoint;
    if (endpoint) reasons.push(...endpoint.reasons);
  }

  if (INVISIBLE.test(raw)) reasons.push("It contains invisible characters.");
  const oneLine = text.replace(/\s+/g, " ");
  if (HIDDEN_INSTRUCTIONS.some((p) => p.test(oneLine))) {
    reasons.push("Its text may be giving instructions to AI agents.");
  }

  const name = squash(s.name);
  if (OUR_NAMES.has(name) || OUR_NAMES.has(squash(s.name.split(".").pop()!)) || /aipages|2xcel/.test(name)) {
    reasons.push("Its name looks like one of ours.");
  }

  const allowed = new Set([s.developerAddress.toLowerCase(), USDC_ON_BASE]);
  if ((text.match(/0x[a-f0-9]{40}\b/gi) ?? []).some((a) => !allowed.has(a.toLowerCase()))) {
    reasons.push("It mentions a wallet or contract other than the one it was submitted with.");
  }

  return { verdict: reasons.length ? "hold" : "pass", reasons };
}
