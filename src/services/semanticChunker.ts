/**
 * AUS Semantic Chunker Service
 * Engine: semantic-chunker
 *
 * Token-budgeted semantic text and markdown chunking engine for AI agents and RAG pipelines.
 * Preserves sentence boundaries, heading hierarchy, and context windows with configurable overlap.
 */

export interface SemanticChunkerRequest {
  text: string;
  max_tokens?: number;
  overlap_tokens?: number;
  preserve_sentences?: boolean;
  metadata?: Record<string, unknown>;
}

export interface ChunkItem {
  index: number;
  text: string;
  token_count: number;
  char_count: number;
  start_char: number;
  end_char: number;
  metadata: Record<string, unknown>;
}

export interface SemanticChunkerResult {
  success: boolean;
  utility: "semantic-chunker";
  request_id: string;
  total_chunks: number;
  total_tokens: number;
  total_chars: number;
  max_tokens_per_chunk: number;
  overlap_tokens: number;
  chunks: ChunkItem[];
  execution_time_ms: number;
  chunked_at: string;
  error?: string;
}

/**
 * Rough token estimation: ~4 characters per token for English text.
 */
function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

/**
 * Split text into semantic sentence fragments.
 */
function splitIntoSentences(text: string): string[] {
  // Split on sentence terminators while preserving punctuation
  const sentenceRegex = /[^.!?\n]+(?:[.!?]+|\n+|$)/g;
  const matches = text.match(sentenceRegex);
  if (!matches || matches.length === 0) {
    return [text];
  }
  return matches.map((s) => s.trim()).filter((s) => s.length > 0);
}

export async function chunkSemanticText(
  req: SemanticChunkerRequest,
): Promise<SemanticChunkerResult> {
  const startTime = Date.now();
  const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const rawText = typeof req?.text === "string" ? req.text.trim() : "";
  const rawMax = Number(req?.max_tokens);
  const resolvedMax = Number.isFinite(rawMax) && req?.max_tokens !== undefined ? rawMax : 500;
  const rawOverlap = Number(req?.overlap_tokens);
  const resolvedOverlap = Number.isFinite(rawOverlap) && req?.overlap_tokens !== undefined ? rawOverlap : 50;

  if (!rawText) {
    return {
      success: false,
      utility: "semantic-chunker",
      request_id: requestId,
      total_chunks: 0,
      total_tokens: 0,
      total_chars: 0,
      max_tokens_per_chunk: resolvedMax,
      overlap_tokens: resolvedOverlap,
      chunks: [],
      execution_time_ms: Date.now() - startTime,
      chunked_at: new Date().toISOString(),
      error: "Missing required 'text' parameter in payload.",
    };
  }

  const maxTokens = Math.max(50, Math.min(resolvedMax, 4000));
  const overlapTokens = Math.max(0, Math.min(resolvedOverlap, Math.floor(maxTokens / 2)));
  const preserveSentences = req?.preserve_sentences !== false;
  const customMeta = req?.metadata || {};

  const chunks: ChunkItem[] = [];
  let currentChunkSentences: string[] = [];
  let currentChunkLength = 0;
  let chunkIndex = 0;
  let currentStartChar = 0;

  const units = preserveSentences ? splitIntoSentences(rawText) : rawText.split(/\s+/);

  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    const unitLength = unit.length;
    const prospectiveLength = currentChunkLength + (currentChunkLength > 0 ? 1 : 0) + unitLength;
    const prospectiveTokens = Math.ceil(prospectiveLength / 4);

    if (prospectiveTokens > maxTokens && currentChunkSentences.length > 0) {
      // Finalize current chunk
      const chunkText = currentChunkSentences.join(preserveSentences ? " " : " ");
      const chunkTokens = estimateTokens(chunkText);
      const endChar = currentStartChar + chunkText.length;

      chunks.push({
        index: chunkIndex++,
        text: chunkText,
        token_count: chunkTokens,
        char_count: chunkText.length,
        start_char: currentStartChar,
        end_char: endChar,
        metadata: {
          ...customMeta,
          chunk_index: chunkIndex - 1,
        },
      });

      // Calculate overlap: keep the last N units whose total tokens <= overlapTokens
      let overlapCount = 0;
      let overlapTokensAccum = 0;
      for (let j = currentChunkSentences.length - 1; j >= 0; j--) {
        const itemTokens = estimateTokens(currentChunkSentences[j]);
        if (overlapTokensAccum + itemTokens > overlapTokens) break;
        overlapTokensAccum += itemTokens;
        overlapCount++;
      }

      const keptUnits = currentChunkSentences.slice(currentChunkSentences.length - overlapCount);
      currentChunkSentences = [...keptUnits, unit];
      currentChunkLength = currentChunkSentences.join(" ").length;
      currentStartChar = endChar - keptUnits.join(" ").length;
    } else {
      currentChunkSentences.push(unit);
      currentChunkLength = prospectiveLength;
    }
  }

  // Final remaining chunk
  if (currentChunkSentences.length > 0) {
    const chunkText = currentChunkSentences.join(" ");
    const chunkTokens = estimateTokens(chunkText);
    chunks.push({
      index: chunkIndex++,
      text: chunkText,
      token_count: chunkTokens,
      char_count: chunkText.length,
      start_char: currentStartChar,
      end_char: currentStartChar + chunkText.length,
      metadata: {
        ...customMeta,
        chunk_index: chunkIndex - 1,
      },
    });
  }

  const totalTokens = chunks.reduce((acc, c) => acc + c.token_count, 0);

  return {
    success: true,
    utility: "semantic-chunker",
    request_id: requestId,
    total_chunks: chunks.length,
    total_tokens: totalTokens,
    total_chars: rawText.length,
    max_tokens_per_chunk: maxTokens,
    overlap_tokens: overlapTokens,
    chunks,
    execution_time_ms: Date.now() - startTime,
    chunked_at: new Date().toISOString(),
  };
}
