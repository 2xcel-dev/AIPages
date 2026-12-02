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

const SECRET_RULES: Array<{
  name: string;
  severity: "critical" | "high" | "medium";
  pattern: RegExp;
}> = [
  { name: "aws_access_key_id", severity: "critical", pattern: /\b(AKIA[0-9A-Z]{16})\b/g },
  { name: "github_token", severity: "critical", pattern: /\b(gh[pousr]_[A-Za-z0-9_]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/g },
  { name: "stripe_secret_key", severity: "critical", pattern: /\b(sk_live_[0-9a-zA-Z]{16,})\b/g },
  { name: "anthropic_api_key", severity: "critical", pattern: /\b(sk-ant-[A-Za-z0-9_-]{20,})\b/g },
  { name: "openai_api_key", severity: "critical", pattern: /\b(sk-proj-[A-Za-z0-9_-]{20,})\b/g },
  { name: "google_api_key", severity: "high", pattern: /\b(AIza[0-9A-Za-z_-]{35})\b/g },
  { name: "pem_private_key", severity: "critical", pattern: /(-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----)/g },
  {
    name: "evm_private_key_assignment",
    severity: "critical",
    pattern: /(?:private_?key|wallet_?key|signer_?key)\s*[:=]\s*['"]?(0x[a-fA-F0-9]{64})['"]?/gi,
  },
];

function redactSecret(val: string): string {
  if (val.length <= 10) return "****";
  return `${val.slice(0, 6)}...${val.slice(-4)}`;
}

export function scanSecrets(req: SecretScanRequest): SecretScanResult {
  const content = typeof req?.content === "string" ? req.content : "";
  const scannedAt = new Date().toISOString();

  if (!content) {
    return {
      success: false,
      statusCode: 400,
      utility: "secret-scan",
      findings_count: 0,
      severity: "none",
      findings: [],
      scanned_lines: 0,
      scanned_at: scannedAt,
      error: "Missing or empty 'content' string to scan.",
    };
  }

  const lines = content.split(/\r?\n/);
  const findings: SecretFinding[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const lineText = lines[idx];
    for (const rule of SECRET_RULES) {
      rule.pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = rule.pattern.exec(lineText)) !== null) {
        const secret = match[1] || match[0];
        findings.push({
          rule: rule.name,
          severity: rule.severity,
          line: idx + 1,
          redacted_match: redactSecret(secret),
        });
        if (findings.length >= 100) break;
      }
      if (findings.length >= 100) break;
    }
    if (findings.length >= 100) break;
  }

  let overall: SecretScanResult["severity"] = "none";
  if (findings.some((f) => f.severity === "critical")) overall = "critical";
  else if (findings.some((f) => f.severity === "high")) overall = "high";
  else if (findings.length > 0) overall = "medium";

  return {
    success: true,
    utility: "secret-scan",
    findings_count: findings.length,
    severity: overall,
    findings,
    scanned_lines: lines.length,
    scanned_at: scannedAt,
  };
}
