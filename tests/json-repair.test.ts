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

  it("repairs the mistakes AI models make most", () => {
    const cases: [string, unknown][] = [
      ["{'a': True, 'b': False, 'c': None}", { a: true, b: false, c: null }],
      ['Sure! Here is the JSON:\n{"a": 1}\nHope that helps', { a: 1 }],
      ['Here you go:\n```json\n{"a": 1}\n```\nBye', { a: 1 }],
      ['{"a": 1, // note\n "b": /* x */ 2}', { a: 1, b: 2 }],
      ["{'u': 'http://x.com/a//b', }", { u: "http://x.com/a//b" }],
      ["{\u201ca\u201d: \u201cb\u201d}", { a: "b" }],
      ['{"a": "x"\n"b": [1 2]}', { a: "x", b: [1, 2] }],
      ["{'a': 'it's ok'}", { a: "it's ok" }],
      ['{"a": "he said "hi" to me"}', { a: 'he said "hi" to me' }],
      ['{"a": "she said "hi"", "b": 1}', { a: 'she said "hi"', b: 1 }],
      ['{"a": "x\ty"}', { a: "x\ty" }],
      ['{"a": NaN,, "b": 1}', { a: null, b: 1 }],
      ['{"a": 1}}', { a: 1 }],
      ['{"a": [1, 2}', { a: [1, 2] }],
      ['{\\"a\\": \\"b\\"}', { a: "b" }],
      ['{"a": tru', { a: true }],
      ['{"a": "x\\u12', { a: "x" }],
      ['{"a": "",}', { a: "" }],
    ];
    for (const [input, want] of cases) {
      const res = repairJson({ json_string: input });
      assert.equal(res.success, true, `${input} -> ${res.error}`);
      assert.deepEqual(res.parsed, want, input);
      assert.deepEqual(JSON.parse(res.repaired_json), want, input);
      assert.ok(res.fixes_applied.length > 0, input);
    }
  });

  it("refuses, free of charge, when a guess could lose or change data", () => {
    for (const input of [
      '{"a":1}\n{"b":2}', // two answers
      '{"a": {"x": 1}}, "b": 2}', // the rest would be dropped
      '"a": 1',
      'a": 1, "b": [2]',
      '[1,,2]',
      '{"a": [1, 2, ...]}',
      '{"a": , "b": 1}',
      '{"a": }',
      "{a: hello}",
      '{"a": "x" b: 1}',
      '{"a": "she said "hi" and left',
      "[1 000]",
      '["a""b"]',
      '{"a: 1, "b": 2}', // a missing quote must not merge or drop fields
      '{"a": 1, "b: 2}',
      '["x, "y"]',
      '{"a": 1, "b": "x}',
      "hello",
    ]) {
      const res = repairJson({ json_string: input });
      assert.equal(res.success, false, `${input} -> ${res.repaired_json}`);
      assert.equal(res.statusCode, 400);
    }
  });

  it("keeps every digit of long numbers", () => {
    for (const input of ['{"id": 12345678901234567890}', "{id: 12345678901234567890,}"]) {
      const res = repairJson({ json_string: input });
      assert.ok(res.repaired_json.includes("12345678901234567890"));
      assert.ok(res.fixes_applied.includes("long_numbers_exact_only_in_repaired_json"));
    }
    assert.deepEqual(repairJson({ json_string: "[1.10, 1e3, 0.5, -0, 9007199254740991]" }).fixes_applied, []);
  });

  it("recovers a real reply cut off at any point without changing finished fields", () => {
    const doc = JSON.stringify({ id: 7, name: 'Ann "A" O\'Neil', tags: ["x", "y,z", "{"], n: -12.5e3, ok: true, none: null, text: "a\\b\né", list: [[1, 2], [{ k: "v" }]], end: 1 });
    const full = JSON.parse(doc);
    for (let cut = 1; cut < doc.length; cut++) {
      const res = repairJson({ json_string: doc.slice(0, cut) });
      assert.equal(res.success, true, `cut at ${cut}: ${res.error}`);
      const keys = Object.keys(res.parsed as object);
      for (const key of keys.slice(0, -1)) assert.deepEqual((res.parsed as any)[key], full[key], `cut at ${cut}: ${key}`);
    }
  });

  it("stays fast on input built to be slow", () => {
    for (const input of [
      "```" + " ".repeat(300_000) + "x",
      "{" + "a ".repeat(200_000),
      "[" + '"" '.repeat(200_000),
      "[" + ("," + " ".repeat(1000)).repeat(500),
      '{"a":'.repeat(100_000),
      "[".repeat(100_000) + "}".repeat(100_000),
      '["' + "' ".repeat(200_000),
      "[" + "0".repeat(300_000) + "1]",
      `[1${"0".repeat(300_000)}1]`,
      "x ".repeat(200_000) + "{",
      '{\\"'.repeat(100_000),
      '"' + " ".repeat(300_000) + '"x',
      '["x' + ('"' + " ".repeat(1000)).repeat(500) + "z",
    ]) {
      const start = performance.now();
      repairJson({ json_string: input });
      const ms = performance.now() - start;
      assert.ok(ms < 2000, `${input.slice(0, 12)}... took ${Math.round(ms)}ms`);
    }
  });
});
