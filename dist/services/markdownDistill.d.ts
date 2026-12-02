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
export declare function distillMarkdown(req: MarkdownDistillRequest): MarkdownDistillResult;
//# sourceMappingURL=markdownDistill.d.ts.map