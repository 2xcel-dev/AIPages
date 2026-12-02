/**
 * AUS Secret & Credential Scanner Service
 *
 * Scans source text line-by-line for real exposed credential patterns
 * (AWS keys, GitHub PATs, Stripe keys, Anthropic/OpenAI/Gemini keys, PEM
 * private keys, EVM hex private keys) and returns redacted line locations.
 */
export interface SecretScanRequest {
    content: string;
}
export interface SecretFinding {
    rule: string;
    severity: "critical" | "high" | "medium";
    line: number;
    redacted_match: string;
}
export interface SecretScanResult {
    success: boolean;
    statusCode?: number;
    utility: "secret-scan";
    findings_count: number;
    severity: "none" | "medium" | "high" | "critical";
    findings: SecretFinding[];
    scanned_lines: number;
    scanned_at: string;
    error?: string;
}
export declare function scanSecrets(req: SecretScanRequest): SecretScanResult;
//# sourceMappingURL=secretScan.d.ts.map