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

function addFix(fixes: string[], name: string): void {
  if (!fixes.includes(name)) {
    fixes.push(name);
  }
}

/**
 * Single-pass quote-aware JSON token normalizer:
 * - Preserves all characters inside double-quoted strings except literal control newlines/CRs.
 * - Converts single-quoted strings/keys to double-quoted strings, escaping inner `"` and unescaping `\'`.
 * - Quotes unquoted object keys only at valid `{` / `,` object-key boundaries.
 * - Strips trailing commas only outside strings before `}`, `]`, or EOF.
 */
function normalizeJsonSyntax(input: string, fixes: string[]): string {
  const out: string[] = [];
  const containers: Array<"{" | "["> = [];
  let quote: '"' | "'" | null = null;
  let lastSig = "";
  const len = input.length;

  for (let i = 0; i < len; i++) {
    const ch = input[i];

    if (quote === '"') {
      if (ch === "\\") {
        if (i + 1 >= len) {
          // Dangling escape at EOF; omit backslash so balanceDelimiters can close string cleanly
          addFix(fixes, "stripped_dangling_escape");
          break;
        }
        const next = input[i + 1];
        if (next === "\r" || next === "\n") {
          if (next === "\r" && input[i + 2] === "\n") i++;
          out.push("\\n");
          i++;
          addFix(fixes, "escaped_literal_newlines");
          continue;
        }
        if ('"\\/bfnrtu'.includes(next)) {
          out.push("\\", next);
          i++;
          continue;
        }
        if (next === "'") {
          out.push("'");
          i++;
          continue;
        }
        out.push("\\\\", next);
        i++;
        continue;
      }
      if (ch === '"') {
        out.push('"');
        quote = null;
        lastSig = '"';
        continue;
      }
      if (ch === "\r") {
        if (input[i + 1] === "\n") i++;
        out.push("\\n");
        addFix(fixes, "escaped_literal_newlines");
        continue;
      }
      if (ch === "\n") {
        out.push("\\n");
        addFix(fixes, "escaped_literal_newlines");
        continue;
      }
      out.push(ch);
      continue;
    }

    if (quote === "'") {
      if (ch === "\\") {
        if (i + 1 >= len) {
          addFix(fixes, "stripped_dangling_escape");
          break;
        }
        const next = input[i + 1];
        if (next === "'") {
          out.push("'");
          i++;
          continue;
        }
        if (next === '"') {
          out.push('\\"');
          i++;
          continue;
        }
        if (next === "\r" || next === "\n") {
          if (next === "\r" && input[i + 2] === "\n") i++;
          out.push("\\n");
          i++;
          addFix(fixes, "escaped_literal_newlines");
          continue;
        }
        if ('\\/bfnrtu'.includes(next)) {
          out.push("\\", next);
          i++;
          continue;
        }
        out.push("\\\\", next);
        i++;
        continue;
      }
      if (ch === "'") {
        out.push('"');
        quote = null;
        lastSig = '"';
        continue;
      }
      if (ch === '"') {
        out.push('\\"');
        continue;
      }
      if (ch === "\r") {
        if (input[i + 1] === "\n") i++;
        out.push("\\n");
        addFix(fixes, "escaped_literal_newlines");
        continue;
      }
      if (ch === "\n") {
        out.push("\\n");
        addFix(fixes, "escaped_literal_newlines");
        continue;
      }
      out.push(ch);
      continue;
    }

    // Outside any string literal
    if (ch === '"') {
      quote = '"';
      out.push('"');
      continue;
    }

    if (ch === "'") {
      quote = "'";
      out.push('"');
      addFix(fixes, "normalized_single_quotes");
      continue;
    }

    if (ch === "{") {
      containers.push("{");
      lastSig = "{";
      out.push(ch);
      continue;
    }

    if (ch === "[") {
      containers.push("[");
      lastSig = "[";
      out.push(ch);
      continue;
    }

    if (ch === "}" || ch === "]") {
      const expectedOpen = ch === "}" ? "{" : "[";
      if (containers.length > 0 && containers[containers.length - 1] === expectedOpen) {
        containers.pop();
      }
      lastSig = ch;
      out.push(ch);
      continue;
    }

    if (ch === ",") {
      let j = i + 1;
      while (j < len && /\s/.test(input[j])) j++;
      if (j >= len || input[j] === "}" || input[j] === "]") {
        addFix(fixes, "removed_trailing_commas");
        continue;
      }
      lastSig = ",";
      out.push(",");
      continue;
    }

    // Unquoted object key check: inside `{` after `{` or `,`, followed by `:`
    const inObject = containers.length > 0 && containers[containers.length - 1] === "{";
    if (inObject && (lastSig === "{" || lastSig === ",") && /[a-zA-Z_$]/.test(ch)) {
      let end = i + 1;
      while (end < len && /[a-zA-Z0-9_$-]/.test(input[end])) end++;
      let after = end;
      while (after < len && /\s/.test(input[after])) after++;
      if (after < len && input[after] === ":") {
        const key = input.slice(i, end);
        out.push(`"${key}"`);
        addFix(fixes, "quoted_unquoted_keys");
        lastSig = '"';
        i = end - 1;
        continue;
      }
    }

    if (!/\s/.test(ch)) {
      lastSig = ch;
    }
    out.push(ch);
  }

  return out.join("");
}

export function balanceDelimiters(input: string, fixes: string[]): string {
  const stack: Array<"}" | "]"> = [];
  // Track per-object member state so truncated keys/colons can be closed into valid JSON
  const objStates: Array<"expect_key" | "got_key" | "expect_val" | "got_val"> = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      if (!inString && stack.length > 0 && stack[stack.length - 1] === "}") {
        const topIdx = objStates.length - 1;
        if (objStates[topIdx] === "expect_key") objStates[topIdx] = "got_key";
        else if (objStates[topIdx] === "expect_val") objStates[topIdx] = "got_val";
      }
      continue;
    }
    if (inString) continue;

    if (ch === "{") {
      if (stack.length > 0 && stack[stack.length - 1] === "}") {
        const topIdx = objStates.length - 1;
        if (objStates[topIdx] === "expect_val") objStates[topIdx] = "got_val";
      }
      stack.push("}");
      objStates.push("expect_key");
    } else if (ch === "[") {
      if (stack.length > 0 && stack[stack.length - 1] === "}") {
        const topIdx = objStates.length - 1;
        if (objStates[topIdx] === "expect_val") objStates[topIdx] = "got_val";
      }
      stack.push("]");
    } else if ((ch === "}" || ch === "]") && stack.length > 0 && stack[stack.length - 1] === ch) {
      stack.pop();
      if (ch === "}") objStates.pop();
    } else if (ch === ":" && stack.length > 0 && stack[stack.length - 1] === "}") {
      objStates[objStates.length - 1] = "expect_val";
    } else if (ch === ",") {
      if (stack.length > 0 && stack[stack.length - 1] === "}") {
        objStates[objStates.length - 1] = "expect_key";
      }
    } else if (!/\s/.test(ch) && stack.length > 0 && stack[stack.length - 1] === "}") {
      const topIdx = objStates.length - 1;
      if (objStates[topIdx] === "expect_val") objStates[topIdx] = "got_val";
    }
  }

  let out = input;
  if (inString) {
    if (escaped && out.endsWith("\\")) {
      out = out.slice(0, -1);
      addFix(fixes, "stripped_dangling_escape");
    }
    out += '"';
    addFix(fixes, "closed_unterminated_string");
    if (stack.length > 0 && stack[stack.length - 1] === "}") {
      const topIdx = objStates.length - 1;
      if (objStates[topIdx] === "expect_key") objStates[topIdx] = "got_key";
      else if (objStates[topIdx] === "expect_val") objStates[topIdx] = "got_val";
    }
  }

  // Clean up truncated trailing `,` or `:` outside strings before closing brackets/braces
  const trimmedOut = out.trimEnd();
  if (!inString && trimmedOut.endsWith(",")) {
    out = trimmedOut.slice(0, -1);
    addFix(fixes, "removed_trailing_commas");
    if (stack.length > 0 && stack[stack.length - 1] === "}") {
      objStates[objStates.length - 1] = "got_val";
    }
  } else if (stack.length > 0 && stack[stack.length - 1] === "}") {
    const topState = objStates[objStates.length - 1];
    if (topState === "expect_val" && trimmedOut.endsWith(":")) {
      out = `${trimmedOut} null`;
      addFix(fixes, "filled_truncated_value");
    } else if (topState === "got_key") {
      out = `${trimmedOut}: null`;
      addFix(fixes, "filled_truncated_value");
    }
  }

  if (stack.length > 0) {
    out += stack.reverse().join("");
    addFix(fixes, "closed_unbalanced_brackets");
  }
  return out;
}

export function repairJson(req: JsonRepairRequest): JsonRepairResult {
  if (!req || typeof req !== "object" || typeof req.json_string !== "string") {
    return {
      success: false,
      statusCode: 400,
      utility: "json-repair",
      repaired_json: "",
      parsed: null,
      fixes_applied: [],
      error: "Missing or invalid 'json_string': expected a non-empty string.",
    };
  }

  const raw = req.json_string;
  if (!raw.trim()) {
    return {
      success: false,
      statusCode: 400,
      utility: "json-repair",
      repaired_json: "",
      parsed: null,
      fixes_applied: [],
      error: "Missing or empty 'json_string' field.",
    };
  }

  const fixes: string[] = [];
  let candidate = raw.trim();

  // 1. Strip markdown code fences if present
  const fenceMatch = candidate.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    candidate = fenceMatch[1].trim();
    addFix(fixes, "stripped_markdown_fence");
  } else if (candidate.startsWith("```")) {
    candidate = candidate.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
    addFix(fixes, "stripped_partial_markdown_fence");
  }

  try {
    const parsed = JSON.parse(candidate);
    return {
      success: true,
      utility: "json-repair",
      repaired_json: JSON.stringify(parsed, null, 2),
      parsed,
      fixes_applied: fixes,
    };
  } catch {
    // Continue deterministic quote-aware repairs
  }

  // 2. Quote-aware syntax normalization (newlines, single quotes, unquoted keys, trailing commas)
  candidate = normalizeJsonSyntax(candidate, fixes);

  // 3. Balance truncated/unclosed strings, trailing punctuation, braces, and brackets
  candidate = balanceDelimiters(candidate, fixes);

  try {
    const parsed = JSON.parse(candidate);
    return {
      success: true,
      utility: "json-repair",
      repaired_json: JSON.stringify(parsed, null, 2),
      parsed,
      fixes_applied: fixes,
    };
  } catch (err: unknown) {
    return {
      success: false,
      statusCode: 400,
      utility: "json-repair",
      repaired_json: candidate,
      parsed: null,
      fixes_applied: fixes,
      error: `Unable to repair malformed JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
