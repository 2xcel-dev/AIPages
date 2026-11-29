export interface ToolRequest {
    input: string;
    options?: {
        format?: string;
    };
}
export interface ToolResult {
    success: boolean;
    output: string;
    processed_at: string;
    checksum: string;
}
export declare function executeTool(req: ToolRequest): Promise<ToolResult>;
//# sourceMappingURL=priority-indexer-bounty-1795780332744.d.ts.map