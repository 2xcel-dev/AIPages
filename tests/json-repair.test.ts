import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { repairJson } from "../src/services/jsonRepair.js";

describe("repairJson (src/services/jsonRepair.ts)", () => {
  it("returns 400 without throwing on null, non-string, empty, or whitespace-only json_string", () => {
    for (const badReq of [
      null,
      undefined,
      {},
      { json_string: null },
      { json_string: undefined },
      { json_string: 12345 },
      { json_string: { nested: true } },
      { json_string: "" },
      { json_string: "   \r\n\t  " },
    ]) {
      const res = repairJson(badReq as any);
      assert.equal(res.success, false);
      assert.equal(res.statusCode, 400);
      assert.equal(res.utility, "json-repair");
      assert.equal(res.parsed, null);
      assert.ok(typeof res.error === "string" && res.error.length > 0);
    }
  });

  it("passes valid JSON through cleanly with empty fixes_applied", () => {
    const res = repairJson({
      json_string: '{"agent":"aipages","ok":true,"items":[1,2,3]}',
    });
    assert.equal(res.success, true);
    assert.deepEqual(res.parsed, { agent: "aipages", ok: true, items: [1, 2, 3] });
    assert.deepEqual(res.fixes_applied, []);
  });

  it("strips full and partial markdown code fences", () => {
    const fenced = repairJson({
      json_string: '```json\n{"status": "active", "count": 3,}\n```',
    });
    assert.equal(fenced.success, true);
    assert.deepEqual(fenced.parsed, { status: "active", count: 3 });
    assert.ok(fenced.fixes_applied.includes("stripped_markdown_fence"));

    const partial = repairJson({
      json_string: '```json\n{"status": "partial", "items": [1, 2',
    });
    assert.equal(partial.success, true);
    assert.deepEqual(partial.parsed, { status: "partial", items: [1, 2] });
  });

  it("never corrupts commas, quotes, brackets, or colons inside double-quoted strings", () => {
    const input = `{
      unquoted_key: "say 'hi', ] and keep, }",
      'second_key': "url: https://aipages.tech:443/test, }",
      list: ["a, ]", "b, }",],
    }`;
    const res = repairJson({ json_string: input });
    assert.equal(res.success, true);
    assert.deepEqual(res.parsed, {
      unquoted_key: "say 'hi', ] and keep, }",
      second_key: "url: https://aipages.tech:443/test, }",
      list: ["a, ]", "b, }"],
    });
  });

  it("converts single-quoted keys/strings and escapes inner double quotes cleanly", () => {
    const res = repairJson({
      json_string: "{'msg': 'say \"ok\" now', 'items': ['one \"1\"', 'it\\'s fine']}",
    });
    assert.equal(res.success, true);
    assert.deepEqual(res.parsed, {
      msg: 'say "ok" now',
      items: ['one "1"', "it's fine"],
    });
  });

  it("escapes literal newlines and carriage returns inside string values before parsing", () => {
    const rawWithLiteralNewlines =
      '{"summary": "Line one\nLine two\r\nLine three\rEnd", \'note\': \'Single\nline\'}';
    const res = repairJson({ json_string: rawWithLiteralNewlines });
    assert.equal(res.success, true);
    assert.deepEqual(res.parsed, {
      summary: "Line one\nLine two\nLine three\nEnd",
      note: "Single\nline",
    });
  });

  it("cleanly closes truncated trailing colons, trailing commas, unclosed strings, and brackets/braces", () => {
    // 1. Truncated right after colon `:`
    const trailingColon = repairJson({
      json_string: '{"complete": 42, "truncated_value":',
    });
    assert.equal(trailingColon.success, true);
    assert.deepEqual(trailingColon.parsed, {
      complete: 42,
      truncated_value: null,
    });

    // 2. Truncated right after comma `,` in object and array
    const trailingCommaObj = repairJson({
      json_string: '{"a": 1, "b": [10, 20,',
    });
    assert.equal(trailingCommaObj.success, true);
    assert.deepEqual(trailingCommaObj.parsed, { a: 1, b: [10, 20] });

    // 3. Truncated mid-string value and mid-key
    const midValue = repairJson({
      json_string: '{"user": "alice", "bio": "building autonomous agents\\',
    });
    assert.equal(midValue.success, true);
    assert.deepEqual(midValue.parsed, {
      user: "alice",
      bio: "building autonomous agents",
    });

    const midKey = repairJson({
      json_string: '{"user": "alice", "unfinished_ke',
    });
    assert.equal(midKey.success, true);
    assert.equal((midKey.parsed as any).user, "alice");
  });

  it("returns 400 when input cannot be repaired into valid JSON", () => {
    const res = repairJson({ json_string: ">>> definitely not json <<<" });
    assert.equal(res.success, false);
    assert.equal(res.statusCode, 400);
    assert.equal(res.parsed, null);
  });
});
