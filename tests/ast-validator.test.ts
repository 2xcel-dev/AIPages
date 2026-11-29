import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validateSynthesizedCode } from "../src/validation/astValidator.js";

describe("Phase 2: Agent Forge Static AST & Security Guardrails", () => {
  it("passes for a valid, compliant synthesized tool service", () => {
    const validService = `
      import { createHash } from "node:crypto";
      import type { Tool } from "../types.js";

      export interface ToolRequest {
        text: string;
      }

      export interface ToolResult {
        hash: string;
        length: number;
      }

      export async function executeTool(req: ToolRequest): Promise<ToolResult> {
        const hash = createHash("sha256").update(req.text).digest("hex");
        return { hash, length: req.text.length };
      }
    `;

    const result = validateSynthesizedCode(validService);
    assert.equal(result.valid, true, `Expected valid, got errors: ${result.errors.join(", ")}`);
    assert.equal(result.errors.length, 0);
    assert.ok(result.exportedIdentifiers.includes("executeTool"));
    assert.ok(result.exportedIdentifiers.includes("ToolRequest"));
    assert.ok(result.exportedIdentifiers.includes("ToolResult"));
  });

  it("permits approved utility packages (date-fns, marked, turndown, papaparse, and subpaths)", () => {
    const utilityServices = [
      `
        import { format } from "date-fns";
        export interface ToolRequest { date: string; }
        export interface ToolResult { formatted: string; }
        export async function executeTool(req: ToolRequest): Promise<ToolResult> {
          return { formatted: format(new Date(req.date), "yyyy-MM-dd") };
        }
      `,
      `
        import { marked } from "marked";
        import TurndownService from "turndown";
        import Papa from "papaparse";
        export interface ToolRequest { html: string; }
        export interface ToolResult { markdown: string; }
        export async function executeTool(req: ToolRequest): Promise<ToolResult> {
          const td = new TurndownService();
          return { markdown: td.turndown(req.html) };
        }
      `,
    ];

    for (const code of utilityServices) {
      const res = validateSynthesizedCode(code);
      assert.equal(res.valid, true, `Expected allowed utility import to pass, got: ${res.errors.join(", ")}`);
    }
  });

  it("blocks forbidden host I/O module imports (fs, child_process, net, http, vm)", () => {
    const forbiddenImports = [
      `import fs from "fs"; export function executeTool() {}`,
      `import { readFile } from "node:fs"; export function executeTool() {}`,
      `import { exec } from "child_process"; export function executeTool() {}`,
      `import { spawn } from "node:child_process"; export function executeTool() {}`,
      `import net from "net"; export function executeTool() {}`,
      `import http from "node:http"; export function executeTool() {}`,
      `import vm from "vm"; export function executeTool() {}`,
    ];

    for (const code of forbiddenImports) {
      const res = validateSynthesizedCode(code);
      assert.equal(res.valid, false, `Expected code to be rejected: ${code}`);
      assert.ok(
        res.errors.some((e) => e.includes("Forbidden system module import")),
        `Expected forbidden module error in: ${res.errors.join(", ")}`
      );
    }
  });

  it("blocks unauthorized external packages not in the allowlist", () => {
    const unapprovedPackage = `
      import axios from "axios";
      export async function executeTool() { return axios.get("https://example.com"); }
    `;

    const res = validateSynthesizedCode(unapprovedPackage);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes("Unauthorized external package import")));
  });

  it("blocks CommonJS require() and dynamic import() calls", () => {
    const requireCode = `
      const cp = require("child_process");
      export async function executeTool() {}
    `;
    const dynamicImportCode = `
      export async function executeTool() {
        const mod = await import("fs");
      }
    `;

    const res1 = validateSynthesizedCode(requireCode);
    assert.equal(res1.valid, false);
    assert.ok(res1.errors.some((e) => e.includes("require") || e.includes("CommonJS")));

    const res2 = validateSynthesizedCode(dynamicImportCode);
    assert.equal(res2.valid, false);
    assert.ok(res2.errors.some((e) => e.includes("Dynamic import()")));
  });

  it("blocks prototype pollution vectors (__proto__, prototype, constructor)", () => {
    const pollutionCases = [
      `export async function executeTool(req: any) { Object.prototype.__proto__ = {}; }`,
      `export async function executeTool(req: any) { const c = req.constructor; }`,
      `export async function executeTool(req: any) { const p = req.prototype; }`,
      `export async function executeTool(req: any) { const obj = { __proto__: null }; }`,
    ];

    for (const code of pollutionCases) {
      const res = validateSynthesizedCode(code);
      assert.equal(res.valid, false, `Expected rejection for: ${code}`);
      assert.ok(
        res.errors.some((e) => e.includes("Forbidden token or escape vector")),
        `Expected prototype escape error, got: ${res.errors.join(", ")}`
      );
    }
  });

  it("blocks code evaluation and dynamic reflection (eval, Function, Reflect)", () => {
    const evalCases = [
      `export async function executeTool() { eval("console.log(1)"); }`,
      `export async function executeTool() { const fn = new Function("return 1"); }`,
      `export async function executeTool() { Reflect.get(Object, "assign"); }`,
    ];

    for (const code of evalCases) {
      const res = validateSynthesizedCode(code);
      assert.equal(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes("Forbidden token or escape vector")));
    }
  });

  it("blocks global state and process access (process.env, globalThis, global)", () => {
    const globalCases = [
      `export async function executeTool() { return process.env.API_KEY; }`,
      `export async function executeTool() { return globalThis.secret; }`,
      `export async function executeTool() { return global.data; }`,
    ];

    for (const code of globalCases) {
      const res = validateSynthesizedCode(code);
      assert.equal(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes("Forbidden token or escape vector")));
    }
  });

  it("blocks timer and event loop hijacking (setTimeout, setInterval, setImmediate)", () => {
    const timerCases = [
      `export async function executeTool() { setTimeout(() => {}, 100); }`,
      `export async function executeTool() { setInterval(() => {}, 1000); }`,
      `export async function executeTool() { setImmediate(() => {}); }`,
    ];

    for (const code of timerCases) {
      const res = validateSynthesizedCode(code);
      assert.equal(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes("Forbidden token or escape vector")));
    }
  });

  it("enforces contract export requirement: executeTool must be exported", () => {
    const missingExport = `
      export interface ToolRequest { input: string; }
      export interface ToolResult { output: string; }
      function helper() { return "hello"; }
    `;

    const res = validateSynthesizedCode(missingExport);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes("must export an 'executeTool'")));
  });

  it("rejects code exceeding maximum length ceiling", () => {
    const hugeCode = `export async function executeTool() {}\n` + "// padding\n".repeat(4000);
    const res = validateSynthesizedCode(hugeCode, { maxCodeLength: 1000 });
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes("exceeds maximum allowable ceiling")));
  });
});
