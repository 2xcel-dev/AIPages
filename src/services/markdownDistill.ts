/**
 * AUS Markdown Distiller & Cleaner Service
 *
 * Strips HTML comments, inline script/style blocks, cookie/newsletter chrome,
 * and excessive whitespace from Markdown documents to minimize LLM token spend.
 */

export interface MarkdownDistillRequest {
  raw_markdown: string;
}

export interface MarkdownDistillResult {
  success: boolean;
  statusCode?: number;
  utility: "markdown-distill";
  cleaned_markdown: string;
  original_tokens: number;
  distilled_tokens: number;
  reduction_pct: number;
  distilled_at: string;
  error?: string;
}

const BOILERPLATE_LINE_RE =
  /^(?:skip to (?:main )?content|accept (?:all )?cookies|cookie preferences|privacy policy|terms of service|subscribe to our newsletter|sign up for our newsletter|share on (?:twitter|x|facebook|linkedin))$/i;

export function distillMarkdown(req: MarkdownDistillRequest): MarkdownDistillResult {
  const raw = typeof req?.raw_markdown === "string" ? req.raw_markdown : "";
  const distilledAt = new Date().toISOString();

  if (!raw.trim()) {
    return {
      success: false,
      statusCode: 400,
      utility: "markdown-distill",
      cleaned_markdown: "",
      original_tokens: 0,
      distilled_tokens: 0,
      reduction_pct: 0,
      distilled_at: distilledAt,
      error: "Missing or empty 'raw_markdown' string.",
    };
  }

  const originalTokens = Math.ceil(raw.length / 4);

  let text = raw
    // Strip HTML comments and stray script/style tags
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");

  const lines = text.split(/\r?\n/);
  const kept: string[] = [];
  let inCodeFence = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      kept.push(rawLine);
      continue;
    }
    if (!inCodeFence && BOILERPLATE_LINE_RE.test(trimmed)) {
      continue;
    }
    kept.push(inCodeFence ? rawLine : rawLine.replace(/[ \t]+$/g, ""));
  }

  const cleaned = kept
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const distilledTokens = Math.ceil(cleaned.length / 4);
  const reductionPct =
    originalTokens > 0
      ? Math.max(0, Math.round(((originalTokens - distilledTokens) / originalTokens) * 1000) / 10)
      : 0;

  return {
    success: true,
    utility: "markdown-distill",
    cleaned_markdown: cleaned,
    original_tokens: originalTokens,
    distilled_tokens: distilledTokens,
    reduction_pct: reductionPct,
    distilled_at: distilledAt,
  };
}
