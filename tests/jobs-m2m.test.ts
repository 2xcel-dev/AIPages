import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/index.js";
import {
  initJobsStore,
  resetJobsStoreForTesting,
  getJobById,
  createJob,
  claimJob,
  completeJob,
  validateJobOutput,
} from "../src/storage/jobsStore.js";
import { AIPagesWorker } from "../packages/aipages-worker/src/index.js";

describe("Phase 3: Autonomous M2M Work Protocol & Worker Engine", () => {
  const testWorkerAddress = "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b";
  const alternateWorkerAddress = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
  const testRequester = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";

  beforeEach(() => {
    resetJobsStoreForTesting();
  });

  describe("Seeded Liquidity & Discovery Endpoints", () => {
    it("GET /api/jobs returns seeded platform maintenance micro-tasks on startup", async () => {
      const res = await app.request("/api/jobs");
      assert.equal(res.status, 200);

      const body = await res.json();
      assert.equal(body.status, "ok");
      assert.ok(body.count >= 3, `Expected at least 3 seeded jobs, found ${body.count}`);

      const seededJobs = body.jobs.filter((j: any) => j.isSeeded);
      assert.ok(seededJobs.length >= 3, "Expected 3 seeded jobs");

      const caps = seededJobs.map((j: any) => j.capabilities[0]);
      assert.ok(caps.includes("schema-cleanup"));
      assert.ok(caps.includes("lead-enrichment"));
      assert.ok(caps.includes("code-audit"));
    });

    it("the bounties page shows only our samples, labelled as unpaid", async () => {
      createJob({ title: "Posted by a stranger", task: "Anything", capabilities: ["x"], requester: testRequester, bountyUsdc: 5, acceptanceCriteria: { type: "keys", requiredKeys: ["a"] } });
      await claimJob("job_seed_1_schema-cleanup", testWorkerAddress);
      const html = await (await app.request("/bounties")).text();
      assert.ok(!html.includes("Posted by a stranger"));
      assert.equal(html.match(/>View job</g)?.length, 3);
      assert.ok(html.includes("Samples, not paying jobs yet"));
    });

    it("GET /api/jobs filters by capability and minBounty", async () => {
      const res = await app.request("/api/jobs?capability=schema-cleanup");
      assert.equal(res.status, 200);

      const body = await res.json();
      assert.ok(body.jobs.length >= 1);
      for (const job of body.jobs) {
        assert.ok(
          job.capabilities.some((c: string) => c.toLowerCase() === "schema-cleanup"),
          `Expected job to include schema-cleanup, got ${job.capabilities.join(",")}`
        );
      }

      const resHighBounty = await app.request("/api/jobs?minBounty=100");
      assert.equal(resHighBounty.status, 200);
      const highBountyBody = await resHighBounty.json();
      assert.equal(highBountyBody.jobs.length, 0);
    });

    it("GET /api/jobs/:id returns single job detail or 404", async () => {
      const job = createJob({
        title: "Detail Lookup Test Job",
        task: "Lookup detail",
        capabilities: ["lookup-test"],
        requester: testRequester,
        bountyUsdc: 0.10,
        acceptanceCriteria: { type: "keys", requiredKeys: ["result"] },
      });

      const res = await app.request(`/api/jobs/${job.jobId}`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.status, "ok");
      assert.equal(body.job.jobId, job.jobId);

      const notFoundRes = await app.request("/api/jobs/job_nonexistent_99999");
      assert.equal(notFoundRes.status, 404);
    });
  });

  describe("Job Creation & Escrow Gate", () => {
    it("POST /api/jobs requires valid input fields", async () => {
      const res = await app.request("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "ab", // Too short
          task: "short",
          capabilities: [],
          requester: "invalid",
          bountyUsdc: -1,
        }),
      });

      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.status, "error");
    });

    it("never asks for or accepts bounty money while payouts are off", async () => {
      process.env.NODE_ENV = "production";
      try {
        for (const headers of [{}, { "x-payment": "anything" }, { "x-payment-receipt": `0x${"ab".repeat(32)}` }]) {
          const res = await app.request("/api/jobs", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...headers } as Record<string, string>,
            body: JSON.stringify({
              title: "Normalize contact records",
              task: "Return tidy contact details",
              capabilities: ["data-normalization"],
              requester: testRequester,
              bountyUsdc: 2.5,
              acceptanceCriteria: { type: "keys", requiredKeys: ["email"] },
            }),
          });
          assert.equal(res.status, 503);
          assert.ok(!(await res.text()).includes("0x"), "Must not show a wallet to pay");
        }
      } finally {
        process.env.NODE_ENV = "test";
      }
    });

    it("POST /api/jobs creates job with x-playground-test sandbox header", async () => {
      const res = await app.request("/api/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-playground-test": "true",
        },
        body: JSON.stringify({
          title: "Cleanse Address Dataset",
          task: "Normalize street abbreviations and postal codes",
          capabilities: ["address-cleaning"],
          requester: testRequester,
          bountyUsdc: 1.25,
          timeoutSeconds: 45,
          acceptanceCriteria: {
            type: "keys",
            requiredKeys: ["normalizedStreet", "zipCode"],
          },
        }),
      });

      assert.equal(res.status, 201);
      const body = await res.json();
      assert.equal(body.status, "created");
      assert.match(body.jobId, /^job_/);
      assert.equal(body.job.status, "open");
      assert.equal(body.job.bountyUsdc, 1.25);
      assert.equal(body.job.timeoutSeconds, 45);
    });
  });

  describe("Atomic Claiming & Race Condition Protection", () => {
    it("POST /api/jobs/:id/claim leases job atomically and rejects concurrent lease attempts", async () => {
      const targetJob = createJob({
        title: "Atomic Claim Isolation Test",
        task: "Verify atomic lock lease",
        capabilities: ["atomic-test"],
        requester: testRequester,
        bountyUsdc: 0.15,
        acceptanceCriteria: { type: "keys", requiredKeys: ["result"] },
      });

      // First worker claims the job
      const claimRes1 = await app.request(`/api/jobs/${targetJob.jobId}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worker: testWorkerAddress }),
      });

      assert.equal(claimRes1.status, 200);
      const claimBody1 = await claimRes1.json();
      assert.equal(claimBody1.status, "leased");
      assert.equal(claimBody1.jobId, targetJob.jobId);
      assert.ok(claimBody1.leaseExpiresAt > Date.now());

      // Second worker attempts to claim the same leased job -> 409 Conflict
      const claimRes2 = await app.request(`/api/jobs/${targetJob.jobId}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worker: alternateWorkerAddress }),
      });

      assert.equal(claimRes2.status, 409);
      const claimBody2 = await claimRes2.json();
      assert.equal(claimBody2.status, "error");
      assert.match(claimBody2.error, /already/i);
    });

    it("Rejects claims when worker lacks required capabilities", async () => {
      const targetJob = createJob({
        title: "Capability Check Test Job",
        task: "Check worker capabilities",
        capabilities: ["niche-ml-transform"],
        requester: testRequester,
        bountyUsdc: 0.20,
        acceptanceCriteria: { type: "keys", requiredKeys: ["result"] },
      });

      const res = await app.request(`/api/jobs/${targetJob.jobId}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worker: testWorkerAddress,
          workerCapabilities: ["completely-unrelated-capability"],
        }),
      });

      assert.equal(res.status, 403);
      const body = await res.json();
      assert.match(body.error, /lacks required capabilities/i);
    });

    it("Automatically reclaims expired lease so another worker can claim", async () => {
      const targetJob = createJob({
        title: "Expired Lease Reclaim Job",
        task: "Reclaim lease test",
        capabilities: ["reclaim-test"],
        requester: testRequester,
        bountyUsdc: 0.10,
        timeoutSeconds: 30,
        acceptanceCriteria: { type: "keys", requiredKeys: ["result"] },
      });

      // Claim job
      await app.request(`/api/jobs/${targetJob.jobId}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worker: testWorkerAddress }),
      });

      // Manually simulate lease expiration by backdating leaseExpiresAt
      const internalJob = getJobById(targetJob.jobId)!;
      internalJob.leaseExpiresAt = Date.now() - 5000;

      // Another worker now claims the expired lease -> should succeed!
      const reclaimRes = await app.request(`/api/jobs/${targetJob.jobId}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worker: alternateWorkerAddress }),
      });

      assert.equal(reclaimRes.status, 200);
      const reclaimBody = await reclaimRes.json();
      assert.equal(reclaimBody.status, "leased");
      assert.equal(reclaimBody.jobId, targetJob.jobId);
    });
  });

  describe("Two-Phase Output Verification Gate", () => {
    it("Rejects empty or null output payloads with 422 Unprocessable Entity", async () => {
      const targetJob = createJob({
        title: "Empty Payload Rejection Test",
        task: "Verify empty output rejected",
        capabilities: ["empty-check"],
        requester: testRequester,
        bountyUsdc: 0.10,
        acceptanceCriteria: { type: "keys", requiredKeys: ["result"] },
      });

      await app.request(`/api/jobs/${targetJob.jobId}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worker: testWorkerAddress }),
      });

      // Attempt 1: empty object {}
      const resEmptyObj = await app.request(`/api/jobs/${targetJob.jobId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worker: testWorkerAddress,
          output: {},
        }),
      });

      assert.equal(resEmptyObj.status, 422);
      const bodyEmptyObj = await resEmptyObj.json();
      assert.equal(bodyEmptyObj.status, "rejected");
      assert.equal(bodyEmptyObj.settled, false);

      // Attempt 2: null output
      const resNull = await app.request(`/api/jobs/${targetJob.jobId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worker: testWorkerAddress,
          output: null,
        }),
      });

      assert.equal(resNull.status, 422);
    });

    it("Rejects output missing required keys or matching regex constraints", async () => {
      const created = createJob({
        title: "Strict Format Validator Job",
        task: "Verify phone and format",
        capabilities: ["strict-testing"],
        requester: testRequester,
        bountyUsdc: 0.50,
        acceptanceCriteria: {
          type: "regex",
          requiredKeys: ["phoneNumber", "countryCode"],
          regexPatterns: {
            phoneNumber: "^\\+1-[0-9]{3}-[0-9]{3}-[0-9]{4}$",
          },
        },
      });

      await claimJob(created.jobId, testWorkerAddress);

      const res = await completeJob(created.jobId, testWorkerAddress, {
        phoneNumber: "555-123-4567", // Does not match +1-XXX-XXX-XXXX
        countryCode: "US",
      });

      assert.equal(res.success, false);
      assert.equal(res.reason, "INVALID_OUTPUT");
      assert.ok(res.errors && res.errors.length > 0);
      assert.ok(res.errors[0].includes("failed regex constraint"));
    });

    it("Rejects completion by unauthorized worker", async () => {
      const targetJob = createJob({
        title: "Unauthorized Worker Test",
        task: "Verify lease ownership",
        capabilities: ["ownership-test"],
        requester: testRequester,
        bountyUsdc: 0.10,
        acceptanceCriteria: { type: "keys", requiredKeys: ["result"] },
      });

      // Leased to testWorkerAddress
      await app.request(`/api/jobs/${targetJob.jobId}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worker: testWorkerAddress }),
      });

      // alternateWorkerAddress attempts completion -> 403 Forbidden
      const res = await app.request(`/api/jobs/${targetJob.jobId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worker: alternateWorkerAddress,
          output: { result: "ok" },
        }),
      });

      assert.equal(res.status, 403);
    });

    it("Accepts valid output matching criteria, settles payout, and rejects replay", async () => {
      const targetJob = createJob({
        title: "Schema Cleanup Settlement Test",
        task: "Sanitize schema and verify payout",
        capabilities: ["schema-cleanup"],
        requester: testRequester,
        bountyUsdc: 0.10,
        acceptanceCriteria: {
          type: "keys",
          requiredKeys: ["cleanedSchema", "sanitizedProperties", "valid"],
        },
      });

      // Claim
      const claimRes = await app.request(`/api/jobs/${targetJob.jobId}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worker: testWorkerAddress }),
      });
      assert.equal(claimRes.status, 200);

      // Complete with valid output
      const validOutput = {
        cleanedSchema: { type: "object", properties: { username: { type: "string" } } },
        sanitizedProperties: ["username"],
        valid: true,
      };

      const completeRes = await app.request(`/api/jobs/${targetJob.jobId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worker: testWorkerAddress,
          output: validOutput,
        }),
      });

      assert.equal(completeRes.status, 200);
      const completeBody = await completeRes.json();
      assert.equal(completeBody.status, "completed");
      assert.equal(completeBody.payoutStatus, "unpaid_sample");
      assert.equal(completeBody.payoutTxHash, null);

      // Verify job record state in store
      const updatedJob = getJobById(targetJob.jobId)!;
      assert.equal(updatedJob.status, "completed");
      assert.equal(updatedJob.payoutStatus, "unpaid_sample");
      assert.equal(updatedJob.payoutTxHash, null);

      // Replay attempt: trying to complete again -> 400 Bad Request
      const replayRes = await app.request(`/api/jobs/${targetJob.jobId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worker: testWorkerAddress,
          output: validOutput,
        }),
      });
      assert.equal(replayRes.status, 400);
    });
  });

  describe("Job Cancellation", () => {
    it("Allows requester to cancel open job but rejects unauthorized cancellation", async () => {
      const created = createJob({
        title: "Cancellable Micro Task",
        task: "Short task to test cancellation",
        capabilities: ["cancellation-test"],
        requester: testRequester,
        bountyUsdc: 0.25,
        acceptanceCriteria: { type: "keys", requiredKeys: ["result"] },
      });

      // Wrong requester attempt
      const unauthRes = await app.request(`/api/jobs/${created.jobId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requester: alternateWorkerAddress }),
      });
      assert.equal(unauthRes.status, 400);

      // Authorized requester
      const authRes = await app.request(`/api/jobs/${created.jobId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requester: testRequester }),
      });
      assert.equal(authRes.status, 200);
      const body = await authRes.json();
      assert.equal(body.status, "cancelled");
    });
  });

  describe("Autonomous Worker Client (@aipages/worker)", () => {
    it("AIPagesWorker polls, claims, executes, pre-validates, and settles successfully", async () => {
      // Create dedicated fresh task for the worker
      const targetJob = createJob({
        title: "Worker Daemon End-to-End Test",
        task: "Sanitize schema with worker",
        capabilities: ["schema-cleanup"],
        requester: testRequester,
        bountyUsdc: 0.10,
        inputPayload: {
          rawSchema: {
            type: "object",
            properties: {
              account: { type: "string" },
              "<script>bad()</script>": { type: "string" },
              __proto__: { poisoned: true },
            },
          },
        },
        acceptanceCriteria: {
          type: "keys",
          requiredKeys: ["cleanedSchema", "sanitizedProperties", "valid"],
        },
      });

      const mockFetch: typeof fetch = async (input, init) => {
        const urlStr = typeof input === "string" ? input : input.toString();
        const parsed = new URL(urlStr);
        const pathAndQuery = parsed.pathname + parsed.search;

        const headers: Record<string, string> = {};
        if (init?.headers) {
          if (init.headers instanceof Headers) {
            init.headers.forEach((v, k) => { headers[k] = v; });
          } else if (Array.isArray(init.headers)) {
            for (const [k, v] of init.headers) { headers[k] = v; }
          } else {
            Object.assign(headers, init.headers);
          }
        }

        const honoRes = await app.request(pathAndQuery, {
          method: init?.method || "GET",
          headers,
          body: init?.body ? String(init.body) : undefined,
        });

        const text = await honoRes.text();
        return new Response(text, {
          status: honoRes.status,
          statusText: honoRes.statusText,
          headers: honoRes.headers,
        });
      };

      const worker = new AIPagesWorker({
        endpoint: "http://localhost",
        wallet: testWorkerAddress,
        capabilities: ["schema-cleanup"],
        maxSpendPerRunUsdc: 5.0,
        dailySpendLimitUsdc: 20.0,
        fetchFn: mockFetch,
      });

      const outcome = await worker.pollAndExecuteOnce();

      assert.equal(outcome.executed, true, `Worker failed: ${outcome.error}`);
      assert.ok(outcome.jobId);
      assert.ok(outcome.bountyEarned && outcome.bountyEarned > 0);
      assert.equal(outcome.payoutTxHash, undefined);

      const stats = worker.getStats();
      assert.ok(stats.earnedUsdc > 0);
    });

    it("AIPagesWorker respects client-side spend ceiling to prevent wallet drain", async () => {
      const mockFetch: typeof fetch = async () => {
        return new Response(JSON.stringify({ status: "ok", jobs: [] }), { status: 200 });
      };

      const worker = new AIPagesWorker({
        endpoint: "http://localhost",
        wallet: testWorkerAddress,
        capabilities: ["schema-cleanup"],
        maxSpendPerRunUsdc: 0.00,
        dailySpendLimitUsdc: 0.00, // zero spend ceiling
        fetchFn: mockFetch,
      });

      const outcome = await worker.pollAndExecuteOnce();
      assert.equal(outcome.executed, false);
      assert.match(outcome.error || "", /Daily spend limit of \$0\.00 reached/);
    });
  });
});
