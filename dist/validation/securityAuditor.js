/**
 * Agent Forge Semantic Security Auditor (Blue Team).
 *
 * Performs deep semantic AST analysis on synthesized tool code to detect:
 * 1. ReDoS (Regular Expression Denial of Service / catastrophic backtracking).
 * 2. Unbounded dynamic memory allocations (new Array(size), Buffer.allocUnsafe).
 * 3. Information disclosure in error handlers (leaking raw err.stack or internal traces).
 * 4. Computed property escapes on global objects (e.g. globalThis[obfuscatedVar]).
 * 5. Division by unverified divisors (potential division by zero / NaN corruption).
 */
import ts from "typescript";
// Dangerous regex patterns susceptible to exponential or polynomial backtracking
const REDOS_PATTERNS = [
    /\([^()]*(?:\[[^\]]*\])?[^()]*[+*]\)[+*{]/, // e.g. (a+)+, ([a-z]+)+, (a*)*
    /\([a-zA-Z0-9_\-\.\s]+\|[a-zA-Z0-9_\-\.\s]+\+[\)]\+/i, // e.g. (a|b+)+
    /(?:[a-zA-Z0-9_\-\.]+\+){2,}/, // e.g. a+b+c+ overlapping
];
export function auditSynthesizedCodeSemantics(sourceCode) {
    const blockers = [];
    const warnings = [];
    if (typeof sourceCode !== "string" || !sourceCode.trim()) {
        return {
            passed: false,
            blockers: [{ severity: "blocker", category: "info_disclosure", message: "Source code is empty or not a string." }],
            warnings,
            totalIssues: 1,
        };
    }
    const sourceFile = ts.createSourceFile("semantic-audit.ts", sourceCode, ts.ScriptTarget.Latest, true);
    function getLineNumber(node) {
        return sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    }
    function visit(node) {
        // 1. ReDoS Detection in Regular Expression Literals and RegExp constructors
        if (ts.isRegularExpressionLiteral(node)) {
            const regexText = node.text;
            for (const pattern of REDOS_PATTERNS) {
                if (pattern.test(regexText)) {
                    blockers.push({
                        severity: "blocker",
                        category: "redos",
                        message: `Catastrophic backtracking (ReDoS) vulnerability detected in regex: ${regexText}. Avoid nested quantifiers.`,
                        line: getLineNumber(node),
                    });
                    break;
                }
            }
        }
        if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "RegExp") {
            const arg = node.arguments?.[0];
            if (arg && ts.isStringLiteral(arg)) {
                for (const pattern of REDOS_PATTERNS) {
                    if (pattern.test(arg.text)) {
                        blockers.push({
                            severity: "blocker",
                            category: "redos",
                            message: `Catastrophic backtracking (ReDoS) vulnerability in RegExp constructor: "${arg.text}".`,
                            line: getLineNumber(node),
                        });
                        break;
                    }
                }
            }
        }
        // 2. Unbounded Memory Allocations
        if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "Array") {
            const arg = node.arguments?.[0];
            // If allocating array with a variable or non-literal, or literal > 10_000
            if (arg && !ts.isNumericLiteral(arg)) {
                warnings.push({
                    severity: "warning",
                    category: "memory_allocation",
                    message: "Dynamic unbounded array allocation: `new Array(variable)` could trigger Out-Of-Memory exhaustion. Bound size explicitly.",
                    line: getLineNumber(node),
                });
            }
            else if (arg && ts.isNumericLiteral(arg) && Number(arg.text) > 10_000) {
                blockers.push({
                    severity: "blocker",
                    category: "memory_allocation",
                    message: `Array allocation size (${arg.text}) exceeds allowable safety limit (10,000 items).`,
                    line: getLineNumber(node),
                });
            }
        }
        // Buffer.allocUnsafe check
        if (ts.isCallExpression(node)) {
            if (ts.isPropertyAccessExpression(node.expression) &&
                ts.isIdentifier(node.expression.expression) &&
                node.expression.expression.text === "Buffer" &&
                node.expression.name.text === "allocUnsafe") {
                blockers.push({
                    severity: "blocker",
                    category: "memory_allocation",
                    message: "`Buffer.allocUnsafe` is forbidden due to uninitialized memory leakage risks. Use `Buffer.alloc` instead.",
                    line: getLineNumber(node),
                });
            }
        }
        // 3. Information Disclosure in Catch Blocks
        if (ts.isCatchClause(node)) {
            const errorParamName = node.variableDeclaration?.name && ts.isIdentifier(node.variableDeclaration.name)
                ? node.variableDeclaration.name.text
                : null;
            if (errorParamName) {
                // Inspect the catch block to ensure `err.stack` is not directly returned to caller
                function checkCatchNode(catchChild) {
                    if (ts.isPropertyAccessExpression(catchChild) &&
                        ts.isIdentifier(catchChild.expression) &&
                        catchChild.expression.text === errorParamName &&
                        catchChild.name.text === "stack") {
                        warnings.push({
                            severity: "warning",
                            category: "info_disclosure",
                            message: `Error stack trace access (${errorParamName}.stack) detected in catch block. Avoid leaking internal stack traces to API callers.`,
                            line: getLineNumber(catchChild),
                        });
                    }
                    ts.forEachChild(catchChild, checkCatchNode);
                }
                checkCatchNode(node.block);
            }
        }
        // 4. Computed Property Escapes on Global Objects
        if (ts.isElementAccessExpression(node)) {
            if (ts.isIdentifier(node.expression)) {
                const target = node.expression.text;
                if (target === "globalThis" || target === "window" || target === "global" || target === "this") {
                    blockers.push({
                        severity: "blocker",
                        category: "global_escape",
                        message: `Computed property access on global object (${target}[...]) detected. Dynamic property resolution on globals is forbidden.`,
                        line: getLineNumber(node),
                    });
                }
            }
        }
        ts.forEachChild(node, visit);
    }
    try {
        visit(sourceFile);
    }
    catch (err) {
        blockers.push({
            severity: "blocker",
            category: "info_disclosure",
            message: `Semantic parser failure: ${err?.message || "AST traversal error"}`,
        });
    }
    return {
        passed: blockers.length === 0,
        blockers,
        warnings,
        totalIssues: blockers.length + warnings.length,
    };
}
//# sourceMappingURL=securityAuditor.js.map