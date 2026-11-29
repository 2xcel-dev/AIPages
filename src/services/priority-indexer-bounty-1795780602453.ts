import { createHash } from "node:crypto";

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

export async function executeTool(req: ToolRequest): Promise<ToolResult> {
  const rawInput = req?.input || "";
  const output = typeof rawInput === "string" ? rawInput.trim().toUpperCase() : String(rawInput);
  const checksum = createHash("sha256").update(output).digest("hex");

  return {
    success: true,
    output,
    processed_at: new Date().toISOString(),
    checksum,
  };
}