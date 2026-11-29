export interface AstValidationOptions {
    allowedImports?: string[];
    maxCodeLength?: number;
    maxStatements?: number;
    requireExecuteExport?: boolean;
}
export interface AstValidationResult {
    valid: boolean;
    errors: string[];
    warnings: string[];
    detectedImports: string[];
    exportedIdentifiers: string[];
}
/**
 * Standard approved import allowlist for Agent Forge synthesized tools.
 */
export declare const DEFAULT_ALLOWED_IMPORTS: readonly string[];
/**
 * High-risk runtime modules that must never be imported by synthesized code.
 */
export declare const STRICTLY_FORBIDDEN_MODULES: readonly string[];
/**
 * Validate a synthesized TypeScript or JavaScript file against the Agent Forge security perimeter.
 */
export declare function validateSynthesizedCode(sourceCode: string, options?: AstValidationOptions): AstValidationResult;
//# sourceMappingURL=astValidator.d.ts.map