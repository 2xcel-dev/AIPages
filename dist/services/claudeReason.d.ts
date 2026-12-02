/**
 * AUS Claude Reason Service
 *
 * Deep analytical reasoning, chain-of-thought verification, and multi-step inference
 * backed by the live Anthropic Messages API. Fails loudly (503) if ANTHROPIC_API_KEY
 * is not configured — never returns synthetic placeholder reasoning.
 */
export interface ClaudeReasonRequest {
    prompt: string;
    system_instruction?: string;
    max_tokens?: number;
}
export interface ClaudeReasonResult {
    success: boolean;
    statusCode?: number;
    utility: "claude-reason";
    request_id: string;
    model?: string;
    result: string;
    error?: string;
    usage?: {
        input_tokens?: number;
        output_tokens?: number;
    };
}
export declare function executeClaudeReason(req: ClaudeReasonRequest): Promise<ClaudeReasonResult>;
//# sourceMappingURL=claudeReason.d.ts.map