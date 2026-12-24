/**
 * Secure Micro-VM Code Execution Service (Python & TypeScript)
 *
 * Provides containerized/VM execution harness for autonomous agent code blocks
 * with memory ceilings, CPU timeouts, and AST/regex security inspection.
 */
/**
 * Forbidden import and execution patterns for untrusted code
 */
const FORBIDDEN_PATTERNS = [
    /child_process/i,
    /process\.exit/i,
    /__import__\s*\(\s*['"]os['"]\s*\)/i,
    /import\s+os\b/i,
    /import\s+subprocess\b/i,
    /socket\s*\.\s*socket/i,
];
/**
 * Fail-closed until isolated micro-VM container runtime (Firecracker/gVisor) is deployed.
 */
export async function runInSandbox(req) {
    const runtime = req?.runtime === "python" || req?.runtime === "javascript" || req?.runtime === "typescript"
        ? req.runtime
        : "typescript";
    if (!req || typeof req !== "object" || typeof req.code !== "string") {
        return {
            success: false,
            statusCode: 400,
            status: "error",
            exitCode: 1,
            stdout: "",
            stderr: "Missing or invalid 'code' string in payload.",
            executionTimeMs: 0,
            memoryUsedMb: 0,
            runtime,
            securityChecksPassed: false,
            executedAt: new Date().toISOString(),
            error: "Missing or invalid 'code' string in payload.",
        };
    }
    const code = req.code;
    // 1. Static security filter
    for (const pattern of FORBIDDEN_PATTERNS) {
        if (pattern.test(code)) {
            return {
                success: false,
                statusCode: 400,
                status: "rejected",
                exitCode: 1,
                stdout: "",
                stderr: "Execution rejected: forbidden system call or restricted module access detected.",
                executionTimeMs: 1,
                memoryUsedMb: 0,
                runtime,
                securityChecksPassed: false,
                executedAt: new Date().toISOString(),
                error: "Execution rejected: forbidden system call or restricted module access detected.",
            };
        }
    }
    return {
        success: false,
        statusCode: 503,
        status: "error",
        exitCode: 1,
        stdout: "",
        stderr: "sandbox-runner is disabled pending isolated container runtime deployment.",
        executionTimeMs: 0,
        memoryUsedMb: 0,
        runtime,
        securityChecksPassed: false,
        executedAt: new Date().toISOString(),
        error: "sandbox-runner is disabled pending isolated container runtime deployment.",
    };
}
//# sourceMappingURL=sandboxRunner.js.map