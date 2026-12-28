/**
 * TDD Audit Suite 2: Data Layer, Reliability Dates, Pagination/Limit NaN Guards,
 * Admin & Submission Validation, Jobs M2M Routes, and Demand Ticket Routes.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { deriveReliability, type Tool } from "../src/types.js";
import { validateToolRecord } from "../src/validation/toolValidator.js";
import { InMemoryToolStore, MongoToolStore } from "../src/db.js";
import { app } from "../src/index.js";
import { resetJobsStoreForTesting, initJobsStore } from "../src/storage/jobsStore.js";
import { isValidCallbackUrl } from "../src/routes/tickets.js";
import {
  recordUnmetSearch,
  updateUnmetSearch,
  getUnmetSearchByTicket,
} from "../src/analytics.js";

describe("Audit Suite 2: Data Layer, Routes, Jobs, and Tickets", () => {
  describe("1. deriveReliability & validateToolRecord Invalid Dates (src/types.ts)", () => {
    it("returns fresh/degraded/failing for valid timestamps and 'unchecked' without throwing on invalid Date strings", () => {
      const fresh = deriveReliability({
        healthStatus: "active",
        lastChecked: new Date(),
      });
      assert.equal(fresh.reliability, "high");

      const corrupt = deriveReliability({
        healthStatus: "active",
        lastChecked: "not-a-valid-iso-date" as unknown as Date,
      });
      assert.equal(corrupt.reliability, "unchecked");
      assert.equal(corrupt.lastCheckedIso, null);

      // validateToolRecord must also return valid:false instead of throwing RangeError
      const validation = validateToolRecord({
        namespace: "io.example.bad-date",
        name: "bad_date_tool",
        description: "Valid description with invalid lastChecked date",
        connectionType: "stdio",
        healthStatus: "active",
        lastChecked: "invalid-date-value" as unknown as Date,
      });
      assert.equal(validation.valid, false);
    });
  });

  describe("2. ToolStore Edge Cases (src/db.ts)", () => {
    it("InMemoryToolStore handles mismatched embedding lengths in search without NaN scores and sets timestamps in upsertMany", async () => {
      const store = new InMemoryToolStore();
      await store.upsertMany([
        {
          namespace: "io.test.short-vec",
          name: "short_vec",
          description: "Tool with 4-dim vector",
          schema: { type: "object", properties: {} },
          connectionType: "stdio",
          healthStatus: "active",
          lastChecked: new Date(),
          embedding: [1, 0, 0, 0],
          updatedAt: undefined as unknown as Date,
        },
      ]);

      const stored = await store.getByNamespace("io.test.short-vec");
      assert.ok(stored?.createdAt instanceof Date, "upsertMany should populate createdAt");
      assert.ok(stored?.updatedAt instanceof Date, "upsertMany should populate updatedAt");

      // Query with 8-dim vector (mismatched length)
      const hits = await store.search([1, 0, 0, 0, 0.5, 0.5, 0.5, 0.5], 5);
      assert.equal(hits.length, 1);
      assert.equal(Number.isFinite(hits[0].score), true, "Cosine similarity score must not be NaN");
    });

    it("MongoToolStore escapes regex metacharacters in list/count and projects lastChecked in search", async () => {
      let capturedQuery: any = null;
      let capturedPipeline: any[] = null;
      const now = new Date();

      const store = Object.create(MongoToolStore.prototype) as MongoToolStore;
      (store as any).collection = {
        find(q: any) {
          capturedQuery = q;
          return {
            project() {
              return {
                async toArray() {
                  return [];
                },
              };
            },
          };
        },
        async countDocuments(q: any) {
          capturedQuery = q;
          return 0;
        },
        aggregate(pipeline: any[]) {
          capturedPipeline = pipeline;
          return {
            async toArray() {
              const proj = pipeline.find((s) => s.$project)?.$project ?? {};
              const rawDoc: Record<string, any> = {
                namespace: "net.2xcel.aus.schema-sanitizer",
                name: "schema_sanitizer",
                description: "Sanitizer",
                connectionType: "http",
                healthStatus: "active",
                lastChecked: now,
                failureReason: null,
                updatedAt: now,
                score: 0.95,
              };
              const projected: Record<string, any> = { score: 0.95 };
              for (const k of Object.keys(proj)) {
                if (proj[k] === 1 && k in rawDoc) projected[k] = rawDoc[k];
              }
              return [projected];
            },
          };
        },
      };

      await store.list({ q: "c++ [unclosed (regex" });
      const regexStr = capturedQuery?.$or?.[0]?.name?.$regex;
      assert.ok(typeof regexStr === "string");
      assert.doesNotThrow(() => new RegExp(regexStr, "i"), "Escaped $regex must compile cleanly");

      const searchResults = await store.search([0.1, 0.2], 5);
      assert.ok(capturedPipeline);
      assert.equal(
        searchResults[0].reliability,
        "high",
        "MongoToolStore.search must project lastChecked so reliability is not degraded to 'unchecked'",
      );
    });
  });

  describe("3. HTTP Pagination/Limit NaN Guards, /ingest, /api/tools/submit, and IndexNow Key (src/index.ts, src/api/*.ts)", () => {
    it("falls back to safe default limits instead of returning empty arrays when limit=abc or negative", async () => {
      const rTools = await app.request("/api/tools?limit=abc");
      assert.equal(rTools.status, 200);
      const jTools = (await rTools.json()) as any;
      assert.equal(typeof jTools.limit, "number");
      assert.ok(jTools.tools.length > 0, "/api/tools?limit=abc must not slice(0, NaN) to empty");

      const rFeed = await app.request("/api/feed.json?limit=abc");
      assert.equal(rFeed.status, 200);
      const jFeed = (await rFeed.json()) as any;
      assert.ok(jFeed.items.length > 0, "/api/feed.json?limit=abc must not return 0 items");

      const rDir = await app.request("/?limit=abc&offset=xyz&format=json");
      assert.equal(rDir.status, 200);
      const jDir = (await rDir.json()) as any;
      assert.equal(typeof jDir.limit, "number");
      assert.equal(jDir.offset, 0);
      assert.ok(jDir.tools.length > 0);

      const rSearchNan = await app.request("/search?q=schema&limit=abc");
      assert.equal(rSearchNan.status, 200);
      const jSearchNan = (await rSearchNan.json()) as any;
      assert.ok(jSearchNan.results.length > 0, "/search?q=schema&limit=abc must return matches");

      const rSearchNeg = await app.request("/search?q=schema&limit=-5");
      assert.equal(rSearchNeg.status, 200);
      const jSearchNeg = (await rSearchNeg.json()) as any;
      assert.ok(jSearchNeg.results.length >= 1);
    });

    it("POST /ingest returns 400 on malformed JSON or null body instead of unhandled 500", async () => {
      const prevAdmin = process.env.ADMIN_KEY;
      process.env.ADMIN_KEY = "test-admin-secret";
      try {
        const resBadJson = await app.request("/ingest", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-ADMIN-KEY": "test-admin-secret",
          },
          body: "{not-valid-json",
        });
        assert.equal(resBadJson.status, 400);

        const resNull = await app.request("/ingest", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-ADMIN-KEY": "test-admin-secret",
          },
          body: "null",
        });
        assert.equal(resNull.status, 400);
      } finally {
        if (prevAdmin === undefined) delete process.env.ADMIN_KEY;
        else process.env.ADMIN_KEY = prevAdmin;
      }
    });

    it("POST /api/tools/submit rejects NaN costPerCall and array schema", async () => {
      // Form submission with non-numeric costPerCall="abc" -> Number("abc") = NaN
      const formRes = await app.request("/api/tools/submit", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          name: "bad_cost_tool",
          description: "Tool with NaN costPerCall via form data",
          connectionType: "http",
          endpointUrl: "https://example.com/tool",
          pricingModel: "paid",
          costPerCall: "not_a_number",
          developerAddress: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
        }).toString(),
      });
      assert.equal(formRes.status, 400);

      // JSON submission with schema: [] (array instead of JSON Schema object)
      const arrSchemaRes = await app.request("/api/tools/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "array_schema_tool",
          description: "Tool with invalid array schema",
          connectionType: "http",
          endpointUrl: "https://example.com/tool",
          pricingModel: "free",
          costPerCall: 0,
          developerAddress: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
          schema: ["not", "an", "object"],
        }),
      });
      assert.equal(arrSchemaRes.status, 400);
    });

    it("serves the default IndexNow verification key file matching seoNotifier DEFAULT_KEY", async () => {
      const prev = process.env.INDEXNOW_KEY;
      delete process.env.INDEXNOW_KEY;
      try {
        const res = await app.request("/e57cb8c73c4000ea04ba0eb607228cba.txt");
        assert.equal(res.status, 200);
        assert.equal(await res.text(), "e57cb8c73c4000ea04ba0eb607228cba");
      } finally {
        if (prev !== undefined) process.env.INDEXNOW_KEY = prev;
      }
    });
  });

  describe("4. M2M Jobs Queue Edge Cases (src/routes/jobs.ts, src/storage/jobsStore.ts)", () => {
    beforeEach(() => {
      resetJobsStoreForTesting();
    });

    it("returns 400 instead of 500 when JSON body is null on POST /api/jobs, /claim, /complete, /cancel", async () => {
      for (const pathSuffix of [
        "/api/jobs",
        "/api/jobs/job_seed_1_schema-cleanup/claim",
        "/api/jobs/job_seed_1_schema-cleanup/complete",
        "/api/jobs/job_seed_1_schema-cleanup/cancel",
      ]) {
        const res = await app.request(pathSuffix, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "null",
        });
        assert.equal(res.status, 400, `${pathSuffix} with 'null' body must return 400, got ${res.status}`);
      }
    });

    it("handles non-numeric limit=abc on GET /api/jobs and rejects array schema in acceptanceCriteria", async () => {
      const listRes = await app.request("/api/jobs?limit=abc");
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as any;
      assert.ok(listJson.jobs.length > 0, "GET /api/jobs?limit=abc must return seeded jobs");

      const badCritRes = await app.request("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-playground-test": "true" },
        body: JSON.stringify({
          title: "Array Schema Test",
          task: "Test rejecting array as JSON Schema",
          capabilities: ["testing"],
          requester: "agent_test_01",
          bountyUsdc: 1.0,
          acceptanceCriteria: {
            type: "json-schema",
            schema: [],
          },
        }),
      });
      assert.equal(badCritRes.status, 400);
    });

    it("recovers gracefully when .data/jobs.json contains JSON null", () => {
      const jobsPath = path.join(process.env.AIPAGES_DATA_DIR!, "jobs.json");
      fs.mkdirSync(path.dirname(jobsPath), { recursive: true });
      fs.writeFileSync(jobsPath, "null", "utf-8");
      try {
        const map = initJobsStore(true);
        assert.ok(map.size >= 3, "Should recover and re-seed when jobs.json is null");
      } finally {
        resetJobsStoreForTesting();
      }
    });
  });

  describe("5. Demand Tickets & Unmet Search Analytics (src/routes/tickets.ts, src/analytics.ts)", () => {
    it("returns 400 instead of 500 when JSON body is null on ticket demand and bounty routes", async () => {
      const t = recordUnmetSearch("test null ticket body query", "agent-1");

      const r1 = await app.request("/api/tickets/demand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "null",
      });
      assert.equal(r1.status, 400);

      const r2 = await app.request(`/api/tickets/${t.ticketId}/bounty`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "null",
      });
      assert.equal(r2.status, 400);
    });

    it("isValidCallbackUrl blocks private IPv6, CGNAT, 0.0.0.0/8, and embedded credentials while allowing public HTTPS", () => {
      assert.equal(isValidCallbackUrl("https://hooks.example.com/aipages"), true);
      assert.equal(isValidCallbackUrl("https://[fc00::1]/webhook"), false);
      assert.equal(isValidCallbackUrl("https://[fe80::1]/webhook"), false);
      assert.equal(isValidCallbackUrl("https://[::ffff:127.0.0.1]/webhook"), false);
      assert.equal(isValidCallbackUrl("https://[::]/webhook"), false);
      assert.equal(isValidCallbackUrl("https://100.64.0.1/webhook"), false);
      assert.equal(isValidCallbackUrl("https://0.1.2.3/webhook"), false);
      assert.equal(isValidCallbackUrl("https://user:secret@hooks.example.com/webhook"), false);
    });

    it("does NOT regress a 'deployed' ticket back to 'synthesizing' when a bounty is pledged", async () => {
      const rec = recordUnmetSearch(`deployed_tool_${Date.now()}`, "agent-1");
      updateUnmetSearch(rec.ticketId, {
        status: "deployed",
        deployedNamespace: "net.2xcel.aus.deployed-test",
      });

      const res = await app.request(`/api/tickets/${rec.ticketId}/bounty`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bountyUsdc: 6.0,
          pledgerAddress: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
        }),
      });
      assert.equal(res.status, 200);
      const after = getUnmetSearchByTicket(rec.ticketId);
      assert.equal(after?.status, "deployed", "Deployed ticket must not regress to synthesizing");
    });

    it("sanitizes NaN/negative bounty updates and oversized agentId on existing unmet search records", () => {
      const q = `nan_bounty_guard_${Date.now()}`;
      recordUnmetSearch(q, "agent-init", undefined, {
        amountUsdc: 2.5,
        pledgerAddress: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
      });

      const longAgent = "   " + "x".repeat(250) + "   ";
      const updated = recordUnmetSearch(q, longAgent, undefined, {
        amountUsdc: Number.NaN,
        pledgerAddress: "0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C",
      });

      assert.equal(updated.bountyUsdc, 2.5, "NaN bounty update must not corrupt existing bountyUsdc");
      const storedLong = updated.agentIds[updated.agentIds.length - 1];
      assert.ok(storedLong.length <= 100, "Updated agentId must be trimmed and capped to 100 chars");
    });
  });
});
