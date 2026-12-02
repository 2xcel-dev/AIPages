/**
 * AUS Malformed JSON Repair Service
 *
 * Recovers and parses LLM-truncated or syntax-broken JSON payloads by stripping
 * markdown code fences, removing trailing commas, converting single-quoted keys
 * or strings where unambiguous, and closing unclosed brackets/braces.
 */
function balanceDelimiters(input, fixes) {
    const stack = [];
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
            continue;
        }
        if (inString)
            continue;
        if (ch === "{")
            stack.push("}");
        else if (ch === "[")
            stack.push("]");
        else if ((ch === "}" || ch === "]") && stack.length > 0 && stack[stack.length - 1] === ch) {
            stack.pop();
        }
    }
    let out = input;
    if (inString) {
        out += '"';
        fixes.push("closed_unterminated_string");
    }
    if (stack.length > 0) {
        out = out.replace(/,\s*$/, "");
        out += stack.reverse().join("");
        fixes.push("closed_unbalanced_brackets");
    }
    return out;
}
export function repairJson(req) {
    const raw = typeof req?.json_string === "string" ? req.json_string : "";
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
    const fixes = [];
    let candidate = raw.trim();
    // 1. Strip markdown code fences if present
    const fenceMatch = candidate.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    if (fenceMatch) {
        candidate = fenceMatch[1].trim();
        fixes.push("stripped_markdown_fence");
    }
    else if (candidate.startsWith("```")) {
        candidate = candidate.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
        fixes.push("stripped_partial_markdown_fence");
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
    }
    catch {
        // Continue deterministic repairs
    }
    // 2. Remove trailing commas before } or ]
    const withoutTrailingCommas = candidate.replace(/,\s*([}\]])/g, "$1");
    if (withoutTrailingCommas !== candidate) {
        candidate = withoutTrailingCommas;
        fixes.push("removed_trailing_commas");
    }
    // 3. Replace single-quoted keys/values with double quotes when no double quotes wrap them
    const withDoubleQuotedKeys = candidate.replace(/([{,]\s*)'([^'\\]+)'\s*:/g, '$1"$2":');
    if (withDoubleQuotedKeys !== candidate) {
        candidate = withDoubleQuotedKeys;
        fixes.push("double_quoted_keys");
    }
    const withDoubleQuotedStrings = candidate.replace(/:\s*'([^'\\]*)'/g, ': "$1"');
    if (withDoubleQuotedStrings !== candidate) {
        candidate = withDoubleQuotedStrings;
        fixes.push("double_quoted_values");
    }
    // 4. Quote unquoted identifier keys
    const withQuotedIdentifiers = candidate.replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_-]*)\s*:/g, '$1"$2":');
    if (withQuotedIdentifiers !== candidate) {
        candidate = withQuotedIdentifiers;
        fixes.push("quoted_unquoted_keys");
    }
    // 5. Balance unclosed strings / braces / brackets
    candidate = balanceDelimiters(candidate, fixes);
    candidate = candidate.replace(/,\s*([}\]])/g, "$1");
    try {
        const parsed = JSON.parse(candidate);
        return {
            success: true,
            utility: "json-repair",
            repaired_json: JSON.stringify(parsed, null, 2),
            parsed,
            fixes_applied: fixes,
        };
    }
    catch (err) {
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
//# sourceMappingURL=jsonRepair.js.map