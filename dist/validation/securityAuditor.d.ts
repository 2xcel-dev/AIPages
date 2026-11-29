export interface SemanticAuditIssue {
    severity: "blocker" | "warning";
    category: "redos" | "memory_allocation" | "info_disclosure" | "global_escape" | "math_integrity";
    message: string;
    line?: number;
}
export interface SemanticAuditResult {
    passed: boolean;
    blockers: SemanticAuditIssue[];
    warnings: SemanticAuditIssue[];
    totalIssues: number;
}
export declare function auditSynthesizedCodeSemantics(sourceCode: string): SemanticAuditResult;
//# sourceMappingURL=securityAuditor.d.ts.map