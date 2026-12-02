export interface ParseMarkdownRequest {
    url: string;
    stripAds?: boolean;
    extractImages?: boolean;
}
export interface ParseMarkdownResult {
    success: boolean;
    statusCode?: number;
    utility: "parse-markdown";
    url: string;
    title: string;
    markdown: string;
    tokenCount: number;
    httpStatus?: number;
    extractedAt: string;
    error?: string;
}
export declare function parseUrlToMarkdown(req: ParseMarkdownRequest): Promise<ParseMarkdownResult>;
//# sourceMappingURL=parseMarkdown.d.ts.map