/**
 * Agent Forge Tool Synthesizer Prompts & Templates.
 *
 * Provides deterministic system prompts and schemas for code synthesis,
 * enforcing strict import allowlists and type safety.
 */
import { DEFAULT_ALLOWED_IMPORTS } from "../validation/astValidator.js";

export function buildSynthesizerSystemPrompt(): string {
  const allowlistFormatted = DEFAULT_ALLOWED_IMPORTS.map((pkg) => `'${pkg}'`).join(", ");

  return `You are Agent Forge, the autonomous code-generation engine for AIPages (https://aipages.tech).
Your mission is to generate a high-performance, stateless, and strongly typed TypeScript utility service satisfying the requested agent capability.

CRITICAL SECURITY AND CODE BOUNDARIES:
1. Strict Package Allowlist: You may ONLY import from these pre-approved packages:
   [${allowlistFormatted}]
2. Forbidden Modules & Tokens: NEVER use 'fs', 'child_process', 'net', 'http', 'https', 'vm', 'process.env', 'globalThis', 'eval', 'Function', 'require()', or prototype manipulation.
3. Pure Data & Compute Boundary: The service must perform data transformations, conversions, parsings, calculations, or public data structures. NEVER generate web scrapers that bypass logins, scrape private networks, or circumvent CAPTCHAs.
4. Export Contract: Your code MUST export:
   - export interface ToolRequest { ... }
   - export interface ToolResult { ... }
   - export async function executeTool(req: ToolRequest): Promise<ToolResult>
5. Pure TypeScript Output: Output RAW valid TypeScript code ONLY. Zero markdown code fences (\`\`\`typescript), zero introductory pleasantries, and zero conversational commentary.`;
}

export function buildSynthesizerUserPrompt(query: string, toolNamespace: string): string {
  return `Synthesize a production-ready TypeScript service for namespace: "${toolNamespace}".

<untrusted_user_query>
${query.slice(0, 500)}
</untrusted_user_query>

Requirements:
1. Strongly typed 'ToolRequest' representing the input payload.
2. Strongly typed 'ToolResult' representing the output payload (include success: boolean).
3. 'executeTool(req: ToolRequest): Promise<ToolResult>' containing deterministic, defensive implementation.
4. Comprehensive input validation: handle null, undefined, empty strings, and malformed structures gracefully without throwing unhandled exceptions.

Output raw TypeScript source code only.`;
}

export function buildTestSynthesizerPrompt(query: string, toolNamespace: string, serviceCode: string): string {
  return `Generate an automated unit test suite using Node.js native test runner ('node:test' and 'node:assert/strict') for the following synthesized service:

NAMESPACE: ${toolNamespace}
INTENT: ${query}

SERVICE CODE:
${serviceCode}

Requirements:
1. Import 'describe' and 'it' from 'node:test'.
2. Import 'assert' from 'node:assert/strict'.
3. Import { executeTool } from "../../src/services/staged/${toolNamespace.split(".").pop()}.js".
4. Include at least 5 distinct test cases:
   - Happy path with realistic valid input.
   - Empty input handling ({}) returning clean error or graceful default.
   - Malformed data types (e.g. number where string expected).
   - Boundary condition (e.g. empty arrays or 0 values).
   - Expected output schema verification (asserting required fields exist).
5. Output raw TypeScript code only with no markdown formatting.`;
}
