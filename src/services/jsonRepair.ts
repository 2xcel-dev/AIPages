/**
 * AUS Malformed JSON Repair Service
 *
 * Recovers and parses LLM-truncated or syntax-broken JSON payloads. It repairs only
 * what has one sensible meaning and refuses the rest: a refusal is free, a wrong answer is not.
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

/** Raised when the text has no single sensible reading. */
class Unrepairable extends Error {}

const CLOSING_QUOTES: Record<string, string> = { '"': '"', "'": "'", "\u201c": "\u201d\u201c\"", "\u2018": "\u2019\u2018'" };
const LITERALS: Record<string, string> = { True: "true", False: "false", None: "null", NaN: "null", undefined: "null", Infinity: "null", "-Infinity": "null" };
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/** One pass over the text, left to right, so the time taken grows in step with its length. */
function repairSyntax(text: string, fixes: Set<string>): string {
  const len = text.length;
  const out: string[] = [];
  /** What each open bracket is waiting for. "first" is a value or key that no comma came before. */
  const stack: Array<{ close: "}" | "]"; next: "first" | "item" | "colon" | "value" | "comma"; comma: boolean }> = [];
  let rootDone = false;
  let i = 0;

  const isSpace = (ch: string | undefined) => ch !== undefined && /\s/.test(ch);
  const skipSpace = (from: number) => {
    while (from < len && isSpace(text[from])) from++;
    return from;
  };

  /** Does the quote at `at` end the string, or is it a stray quote inside it? */
  const endsString = (at: number, closers: string): boolean => {
    const next = skipSpace(at + 1);
    if (next >= len || ",:}]".includes(text[next])) return true;
    if (text[next] === "/" && (text[next + 1] === "/" || text[next + 1] === "*")) return true;
    if (next === at + 1) {
      // Two quotes in a row: if the second one ends the string, this one is inside it.
      if (!closers.includes(text[next])) return false;
      const after = skipSpace(next + 1);
      return !(after >= len || ",:}]".includes(text[after]));
    }
    return text[next] in CLOSING_QUOTES;
  };

  const readString = (isKey = false): string => {
    const open = text[i++];
    const closers = CLOSING_QUOTES[open];
    if (open === "'") fixes.add("normalized_single_quotes");
    else if (open !== '"') fixes.add("normalized_smart_quotes");
    const str: string[] = ['"'];
    let strayQuotes = 0;
    for (; i < len; i++) {
      const ch = text[i];
      if (ch === "\\") {
        const next = text[i + 1];
        if (next === undefined) {
          fixes.add("stripped_dangling_escape");
          continue;
        }
        i++;
        if (next === "\r" || next === "\n") {
          if (next === "\r" && text[i + 1] === "\n") i++;
          str.push("\\n");
          fixes.add("escaped_literal_newlines");
        } else if (next === "u" && !/^[0-9a-fA-F]{4}$/.test(text.slice(i + 1, i + 5))) {
          if (i + 5 > len && /^[0-9a-fA-F]*$/.test(text.slice(i + 1))) {
            fixes.add("stripped_dangling_escape");
            i = len;
          } else {
            str.push("\\\\u");
          }
        } else if ('"\\/bfnrtu'.includes(next)) {
          str.push("\\", next);
        } else if (next === "'") {
          str.push("'");
        } else {
          str.push("\\\\", next);
        }
      } else if (closers.includes(ch)) {
        // A stray quote in a key means a quote is missing, which would merge two fields.
        if (isKey || endsString(i, closers)) {
          if (open !== "'" && strayQuotes % 2 === 1) throw new Unrepairable(`Unpaired quote before position ${i}`);
          i++;
          str.push('"');
          return str.join("");
        }
        str.push(ch === '"' ? '\\"' : ch);
        fixes.add("escaped_inner_quotes");
        strayQuotes++;
      } else if (ch === '"') {
        str.push('\\"');
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        str.push("\\n");
        fixes.add("escaped_literal_newlines");
      } else if (ch < " ") {
        str.push(JSON.stringify(ch).slice(1, -1));
        fixes.add("escaped_control_characters");
      } else {
        str.push(ch);
      }
    }
    // Cut off, or just missing its quote? In the second case the string has swallowed what came after it.
    if (isKey ? /[:,{}[\]]/.test(str.slice(1).join("")) : "}]".includes(text.at(-1)!)) {
      throw new Unrepairable("A closing quote is missing");
    }
    fixes.add("closed_unterminated_string");
    str.push('"');
    return str.join("");
  };

  const readWord = (): string => {
    const start = i;
    while (i < len && !/[\s,:{}[\]"'\u201c\u201d\u2018\u2019/]/.test(text[i])) i++;
    if (i === start) throw new Unrepairable(`Unexpected character '${text[i]}' at position ${i}`);
    return text.slice(start, i);
  };

  const wordToValue = (word: string): string => {
    if (NUMBER.test(word) || word === "true" || word === "false" || word === "null") return word;
    if (Object.hasOwn(LITERALS, word)) {
      fixes.add("replaced_non_json_literals");
      return LITERALS[word];
    }
    if (i >= len) {
      // The text was cut off in the middle of this word.
      const whole = ["true", "false", "null", "True", "False", "None"].find((w) => w.startsWith(word));
      const number = word.replace(/[eE][+-]?$|\.$/, "");
      if (whole || word === "-" || NUMBER.test(number)) {
        fixes.add("filled_truncated_value");
        return whole ? LITERALS[whole] ?? whole : word === "-" ? "null" : number;
      }
    }
    throw new Unrepairable(`Unexpected text '${word.slice(0, 40)}' at position ${i - word.length}`);
  };

  /** Called before each key or value, to place the comma and check that something may go here. */
  const begin = (): void => {
    const top = stack.at(-1);
    if (!top) return;
    if (top.next === "colon") throw new Unrepairable(`Expected ':' at position ${i}`);
    if (top.next === "comma") {
      if (!isSpace(text[i - 1]) && text[i - 1] !== "/") throw new Unrepairable(`Expected ',' at position ${i}`);
      fixes.add("inserted_missing_commas");
      top.comma = true;
      top.next = "item";
    }
    if (top.comma) out.push(",");
    top.comma = false;
  };

  const finished = (): void => {
    const top = stack.at(-1);
    if (top) top.next = "comma";
    else rootDone = true;
  };

  const close = (): void => {
    const top = stack.pop()!;
    if (top.comma) fixes.add("removed_trailing_commas");
    out.push(top.close);
    finished();
  };

  while (i < len) {
    const ch = text[i];
    if (isSpace(ch)) {
      i++;
      continue;
    }
    if (ch === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) {
      const end = text[i + 1] === "/" ? text.indexOf("\n", i) : text.indexOf("*/", i + 2);
      i = end < 0 ? len : text[end] === "\n" ? end : end + 2;
      fixes.add("removed_comments");
      continue;
    }

    if (rootDone) {
      if (!"}]".includes(out.at(-1)!)) throw new Unrepairable("More than one value found");
      let rest = i;
      while (rest < len && (isSpace(text[rest]) || "}];".includes(text[rest]))) rest++;
      if (rest > i) fixes.add("removed_extra_brackets");
      if (rest < len) {
        // Plain words after the JSON are chatter. Anything that looks like data must not be dropped.
        const tail = text.slice(rest);
        if (/^[,:"']/.test(tail) || /[{}[\]]/.test(tail)) throw new Unrepairable("More data found after the first JSON value");
        fixes.add("removed_surrounding_text");
      }
      break;
    }

    const top = stack.at(-1);
    if (ch === "}" || ch === "]") {
      if (!stack.some((open) => open.close === ch)) throw new Unrepairable(`Unexpected '${ch}' at position ${i}`);
      for (;;) {
        const inner = stack.at(-1)!;
        if (inner.next === "colon" || inner.next === "value") throw new Unrepairable(`Missing value before position ${i}`);
        const matches = inner.close === ch;
        if (!matches) fixes.add("closed_unbalanced_brackets");
        close();
        if (matches) break;
      }
      i++;
    } else if (ch === ",") {
      if (top?.next === "comma") {
        top.next = "item";
        top.comma = true;
      } else if (top?.close === "}" && top.comma) {
        fixes.add("removed_extra_commas");
      } else {
        throw new Unrepairable(`Unexpected ',' at position ${i}`);
      }
      i++;
    } else if (ch === ":") {
      if (top?.next !== "colon") throw new Unrepairable(`Unexpected ':' at position ${i}`);
      out.push(":");
      top.next = "value";
      i++;
    } else if (top?.close === "}" && top.next !== "value") {
      begin();
      if (ch in CLOSING_QUOTES) {
        out.push(readString(true));
      } else {
        const word = readWord();
        if (!/^[a-zA-Z_$][\w$-]*$/.test(word) || text[skipSpace(i)] !== ":") {
          throw new Unrepairable(`Expected a key, found '${word.slice(0, 40)}'`);
        }
        out.push(`"${word}"`);
        fixes.add("quoted_unquoted_keys");
      }
      top.next = "colon";
    } else {
      begin();
      if (ch === "{" || ch === "[") {
        out.push(ch);
        stack.push({ close: ch === "{" ? "}" : "]", next: "first", comma: false });
        i++;
      } else {
        out.push(ch in CLOSING_QUOTES ? readString() : wordToValue(readWord()));
        finished();
      }
    }
  }

  // The text ended early: finish what was started.
  const last = stack.at(-1);
  if (last?.next === "colon" && fixes.has("closed_unterminated_string")) {
    // A half-written key could match, and overwrite, a finished one.
    out.pop();
    if (out.at(-1) === ",") out.pop();
    fixes.delete("closed_unterminated_string");
    fixes.add("removed_truncated_key");
  } else if (last?.next === "colon" || last?.next === "value") {
    out.push(last.next === "colon" ? ":null" : "null");
    fixes.add("filled_truncated_value");
  }
  if (stack.length > 0) fixes.add("closed_unbalanced_brackets");
  while (stack.length > 0) close();

  // Guessing where a stray quote belongs and also guessing at an end or a comma can shift data between fields.
  if (fixes.has("escaped_inner_quotes") && (fixes.has("closed_unterminated_string") || fixes.has("inserted_missing_commas"))) {
    throw new Unrepairable("Quotes inside the text make its meaning unclear");
  }
  return out.join("");
}

/** Digits that matter, to tell whether a number survived being read as a JavaScript number. */
const digits = (n: string) => n.replace(/[eE].*$/, "").replace(/[-.]/g, "").replace(/^0+/, "").replace(/0+$/, "");

/** Long numbers (order IDs, wei amounts) lose digits in JavaScript, so repaired_json keeps their exact text. */
function parseExact(text: string, fixes: Set<string>): { parsed: unknown; repaired_json: string } {
  const parsed = JSON.parse(text);
  const { rawJSON } = JSON as unknown as { rawJSON: (source: string) => unknown };
  const exact = (JSON.parse as any)(text, (_key: string, value: unknown, context: { source?: string }) => {
    const source = context.source;
    if (typeof value !== "number" || !source) return value;
    if (source.length < 400 && digits(source) === digits(String(value))) return value;
    fixes.add("long_numbers_exact_only_in_repaired_json");
    return rawJSON(source);
  });
  return { parsed, repaired_json: JSON.stringify(exact, null, 2) };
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

  const fixes = new Set<string>();
  let candidate = raw.trim();

  if (candidate.startsWith("```")) {
    const closed = candidate.length > 3 && candidate.endsWith("```");
    candidate = candidate.slice(3, closed ? -3 : undefined).replace(/^json/i, "").trim();
    fixes.add(closed ? "stripped_markdown_fence" : "stripped_partial_markdown_fence");
  }

  try {
    let result: { parsed: unknown; repaired_json: string };
    try {
      result = parseExact(candidate, fixes);
    } catch {
      if (/^[{[]\s*\\"/.test(candidate)) {
        // The whole text was escaped once too often: {\"a\": 1}
        candidate = candidate.replace(/\\(["\\])/g, "$1");
        fixes.add("removed_extra_escaping");
      }
      // Chatter before the JSON, such as "Here is the result:"
      const start = candidate.search(/[{[]/);
      const before = candidate.slice(0, Math.max(start, 0));
      if (/^[^\s\d"'\u201c\u2018/-]/.test(before) && !/[}\]]|["']\s*:/.test(before)) {
        candidate = candidate.slice(start);
        fixes.add("removed_surrounding_text");
      }
      result = parseExact(repairSyntax(candidate, fixes), fixes);
    }
    return { success: true, utility: "json-repair", ...result, fixes_applied: [...fixes] };
  } catch (err: unknown) {
    return {
      success: false,
      statusCode: 400,
      utility: "json-repair",
      repaired_json: "",
      parsed: null,
      fixes_applied: [],
      error: `Unable to repair malformed JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
