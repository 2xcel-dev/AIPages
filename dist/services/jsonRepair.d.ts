/**
 * AUS Malformed JSON Repair Service
 *
 * Recovers and parses LLM-truncated or syntax-broken JSON payloads by stripping
 * markdown code fences, removing trailing commas, converting single-quoted keys
 * or strings where unambiguous, and closing unclosed brackets/braces.
 */
export interface JsonRepairRequest {
    json_string: string;
}
export interface JsonRepairResult {
    success: boolean;
    statusCode?: number;
    utility: "json-repair";
    repaired_json: string;
    parsed: unknown;
    fixes_applied: string[];
    error?: string;
}
export declare function repairJson(req: JsonRepairRequest): JsonRepairResult;
//# sourceMappingURL=jsonRepair.d.ts.map