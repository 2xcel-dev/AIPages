/**
 * Agent Forge Static AST & Security Guardrail Validator.
 *
 * Enforces strict compile-time and pre-execution boundaries on AI-synthesized service modules:
 * 1. AST syntax tree traversal via official TypeScript compiler parser.
 * 2. Strict import allowlists (blocks fs, child_process, net, http, process, etc.).
 * 3. Prototype pollution, reflection, and escape vector detection (__proto__, constructor, Reflect, eval).
 * 4. Contract enforcement: module must export executeTool, ToolRequest, and ToolResult.
 * 5. Size and statement complexity caps to prevent resource exhaustion attacks.
 */
import ts from "typescript";
/**
 * Standard approved import allowlist for Agent Forge synthesized tools.
 */
export const DEFAULT_ALLOWED_IMPORTS = [
    "ajv",
    "cheerio",
    "viem",
    "ethers",
    "zod",
    "date-fns",
    "luxon",
    "marked",
    "turndown",
    "papaparse",
    "crypto",
    "node:crypto",
    "node:buffer",
    "../types.js",
    "../../types.js",
    "./utils.js",
    "../utils.js",
];
/**
 * High-risk runtime modules that must never be imported by synthesized code.
 */
export const STRICTLY_FORBIDDEN_MODULES = [
    "fs",
    "node:fs",
    "child_process",
    "node:child_process",
    "net",
    "node:net",
    "http",
    "node:http",
    "https",
    "node:https",
    "dns",
    "node:dns",
    "tls",
    "node:tls",
    "dgram",
    "node:dgram",
    "cluster",
    "node:cluster",
    "worker_threads",
    "node:worker_threads",
    "vm",
    "node:vm",
    "v8",
    "node:v8",
    "perf_hooks",
    "node:perf_hooks",
    "process",
    "node:process",
];
/**
 * Forbidden tokens and identifiers representing prototype escapes, reflection, or shell access.
 */
const FORBIDDEN_IDENTIFIERS = new Set([
    "eval",
    "Function",
    "constructor",
    "__proto__",
    "prototype",
    "process",
    "global",
    "globalThis",
    "Reflect",
    "setImmediate",
    "setTimeout",
    "setInterval",
]);
const MAX_DEFAULT_CODE_LENGTH = 50_000;
const MAX_DEFAULT_STATEMENTS = 250;
function isModuleAllowed(moduleName, allowedSet) {
    if (allowedSet.has(moduleName))
        return true;
    for (const allowed of allowedSet) {
        if (moduleName.startsWith(`${allowed}/`))
            return true;
    }
    return false;
}
/**
 * Validate a synthesized TypeScript or JavaScript file against the Agent Forge security perimeter.
 */
export function validateSynthesizedCode(sourceCode, options = {}) {
    const errors = [];
    const warnings = [];
    const detectedImports = [];
    const exportedIdentifiers = [];
    const maxLen = options.maxCodeLength ?? MAX_DEFAULT_CODE_LENGTH;
    const maxStatements = options.maxStatements ?? MAX_DEFAULT_STATEMENTS;
    const allowedImports = new Set((options.allowedImports ?? DEFAULT_ALLOWED_IMPORTS).map((i) => i.toLowerCase()));
    // 1. Basic structural & length assertions
    if (typeof sourceCode !== "string" || !sourceCode.trim()) {
        return {
            valid: false,
            errors: ["Source code must be a non-empty string."],
            warnings,
            detectedImports,
            exportedIdentifiers,
        };
    }
    if (sourceCode.length > maxLen) {
        errors.push(`Source code length (${sourceCode.length}) exceeds maximum allowable ceiling of ${maxLen} characters.`);
        return {
            valid: false,
            errors,
            warnings,
            detectedImports,
            exportedIdentifiers,
        };
    }
    // 2. Parse TypeScript AST
    let sourceFile;
    try {
        sourceFile = ts.createSourceFile("synthesized-service.ts", sourceCode, ts.ScriptTarget.Latest, true);
    }
    catch (err) {
        return {
            valid: false,
            errors: [`Failed to parse TypeScript AST: ${err?.message || "Syntax Error"}`],
            warnings,
            detectedImports,
            exportedIdentifiers,
        };
    }
    let statementCount = 0;
    // 3. Deep AST Traversal
    function visit(node) {
        statementCount++;
        // Check for ImportDeclarations: `import ... from 'module'`
        if (ts.isImportDeclaration(node)) {
            if (node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
                const moduleName = node.moduleSpecifier.text.toLowerCase().trim();
                detectedImports.push(moduleName);
                if (STRICTLY_FORBIDDEN_MODULES.includes(moduleName)) {
                    errors.push(`Forbidden system module import detected: '${moduleName}'. Access to host I/O is restricted.`);
                }
                else if (!isModuleAllowed(moduleName, allowedImports)) {
                    errors.push(`Unauthorized external package import: '${moduleName}'. Only pre-vetted allowlist packages are permitted.`);
                }
            }
        }
        // Check for dynamic imports: `import('module')`
        if (ts.isCallExpression(node)) {
            if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
                errors.push("Dynamic import() expressions are strictly forbidden in synthesized services.");
            }
            // Check for `require('...')` calls
            if (ts.isIdentifier(node.expression) && node.expression.text === "require") {
                const arg = node.arguments[0];
                if (arg && ts.isStringLiteral(arg)) {
                    const reqModule = arg.text.toLowerCase().trim();
                    detectedImports.push(reqModule);
                    errors.push(`CommonJS require('${reqModule}') is forbidden. Use ESM static imports from the allowlist.`);
                }
                else {
                    errors.push("Dynamic require() calls are strictly forbidden.");
                }
            }
        }
        // Check for forbidden identifiers (eval, Function, process, __proto__, constructor, Reflect, etc.)
        if (ts.isIdentifier(node)) {
            const name = node.text;
            if (FORBIDDEN_IDENTIFIERS.has(name)) {
                // Distinguish harmless object keys or property declarations from access to restricted globals
                const parent = node.parent;
                const isPropertyKey = (ts.isPropertyAssignment(parent) && parent.name === node) ||
                    (ts.isPropertyDeclaration(parent) && parent.name === node) ||
                    (ts.isPropertySignature(parent) && parent.name === node);
                // However, __proto__, constructor, and prototype are forbidden even as property keys
                const isDangerousPrototypeKey = name === "__proto__" || name === "constructor" || name === "prototype";
                if (isDangerousPrototypeKey || !isPropertyKey) {
                    errors.push(`Forbidden token or escape vector detected: '${name}'. Prototype manipulation and runtime escapes are blocked.`);
                }
            }
        }
        // Check for exports
        if ((ts.isFunctionDeclaration(node) ||
            ts.isVariableStatement(node) ||
            ts.isInterfaceDeclaration(node) ||
            ts.isTypeAliasDeclaration(node)) &&
            node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
            if (ts.isFunctionDeclaration(node) && node.name) {
                exportedIdentifiers.push(node.name.text);
            }
            else if (ts.isInterfaceDeclaration(node)) {
                exportedIdentifiers.push(node.name.text);
            }
            else if (ts.isTypeAliasDeclaration(node)) {
                exportedIdentifiers.push(node.name.text);
            }
            else if (ts.isVariableStatement(node)) {
                for (const decl of node.declarationList.declarations) {
                    if (ts.isIdentifier(decl.name)) {
                        exportedIdentifiers.push(decl.name.text);
                    }
                }
            }
        }
        ts.forEachChild(node, visit);
    }
    try {
        visit(sourceFile);
    }
    catch (err) {
        errors.push(`AST traversal error: ${err?.message || "Execution exceeded allowable recursion limits."}`);
    }
    // 4. Complexity bounds
    if (statementCount > maxStatements) {
        errors.push(`AST complexity ceiling exceeded: found ${statementCount} nodes, maximum permitted is ${maxStatements}.`);
    }
    // 5. Contract enforcement: executeTool export
    const requireExecute = options.requireExecuteExport ?? true;
    if (requireExecute) {
        const hasExecuteTool = exportedIdentifiers.includes("executeTool");
        if (!hasExecuteTool) {
            errors.push("Synthesized service must export an 'executeTool' execution function: `export async function executeTool(req: ToolRequest): Promise<ToolResult>`.");
        }
        const hasRequestType = exportedIdentifiers.includes("ToolRequest");
        const hasResultType = exportedIdentifiers.includes("ToolResult");
        if (!hasRequestType || !hasResultType) {
            warnings.push("Recommended contract: synthesized service should export strongly typed 'ToolRequest' and 'ToolResult' interfaces.");
        }
    }
    // Deduplicate errors and warnings
    const uniqueErrors = Array.from(new Set(errors));
    const uniqueWarnings = Array.from(new Set(warnings));
    return {
        valid: uniqueErrors.length === 0,
        errors: uniqueErrors,
        warnings: uniqueWarnings,
        detectedImports: Array.from(new Set(detectedImports)),
        exportedIdentifiers: Array.from(new Set(exportedIdentifiers)),
    };
}
//# sourceMappingURL=astValidator.js.map