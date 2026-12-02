import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  findCannedMarkers,
  assertRealExampleDotCom,
  assertLiveBaseGas,
  assertLiveSandboxResult,
  assertLiveClaudeReason,
  assertLiveLeadEnrich,
  assertLiveGithubSummary,
} from "../scripts/verify-live.js";

describe("verify-live anti-simulation assertions", () => {
  describe("findCannedMarkers", () => {
    it("catches canned markers across all known simulated services", () => {
      const cannedPayloads = [
        {
          markdown:
            "# Extracted Content from example.com\n\nClean, LLM-ready markdown extracted from [https://example.com](https://example.com). DOM bloat, advertisements, and navigation chrome removed.",
        },
        {
          content:
            "# EXAMPLE.COM Content Extraction\n\n**Extraction Strategy**: Stealth Headless Cloud Container\n**Anti-Bot Protection**: Bypassed (Cloudflare/DataDome)\nHigh-density LLM-optimized Markdown extracted from target domain `example.com`.",
        },
        {
          keyContacts: [
            { name: "Alex Rivera", role: "VP of Engineering" },
            { name: "Morgan Chen", role: "Head of Operations" },
          ],
        },
        {
          keyHighlights: [
            "Scoped modifications across core interfaces in honojs/hono",
            "Clean adherence to semantic commit conventions",
          ],
        },
        {
          stdout: "[sandbox-runner] javascript execution completed successfully.",
        },
        {
          result:
            '[claude-reason:opus-5] Analyzed problem with systematic chain-of-thought decomposition.',
        },
      ];

      for (const payload of cannedPayloads) {
        const hits = findCannedMarkers(payload);
        assert.ok(hits.length > 0, `Expected canned markers in ${JSON.stringify(payload)}`);
      }
    });

    it("returns an empty array for authentic non-canned output", () => {
      const realPayload = {
        title: "Example Domain",
        content:
          "Example Domain. This domain is for use in documentation examples without needing permission.",
        blockNumber: 23456789,
      };
      assert.deepEqual(findCannedMarkers(realPayload), []);
    });
  });

  describe("assertRealExampleDotCom", () => {
    it("fails on canned parseMarkdown output", () => {
      const canned = {
        success: true,
        utility: "parse-markdown",
        url: "https://example.com",
        title: "Extracted Content from example.com",
        markdown:
          "# Extracted Content from example.com\n\nClean, LLM-ready markdown extracted from [https://example.com](https://example.com). DOM bloat, advertisements, and navigation chrome removed.",
      };
      const res = assertRealExampleDotCom(canned);
      assert.equal(res.ok, false);
    });

    it("fails on canned browserStealth output", () => {
      const canned = {
        success: true,
        utility: "browser-stealth",
        url: "https://example.com",
        title: "EXAMPLE.COM Content Extraction",
        content:
          "# EXAMPLE.COM Content Extraction\n\n**Extraction Strategy**: Stealth Headless Cloud Container\n**Anti-Bot Protection**: Bypassed (Cloudflare/DataDome)",
      };
      const res = assertRealExampleDotCom(canned);
      assert.equal(res.ok, false);
    });

    it("passes on real example.com illustrative examples text", () => {
      const real = {
        success: true,
        title: "Example Domain",
        markdown:
          "# Example Domain\n\nThis domain is for use in illustrative examples in documents.",
      };
      const res = assertRealExampleDotCom(real);
      assert.equal(res.ok, true);
    });

    it("passes on real example.com documentation examples text", () => {
      const real = {
        success: true,
        title: "Example Domain",
        content:
          "Example Domain — This domain is for use in documentation examples without needing permission.",
      };
      const res = assertRealExampleDotCom(real);
      assert.equal(res.ok, true);
    });
  });

  describe("assertLiveBaseGas", () => {
    const liveBlock = 23_500_000;

    it("fails on hardcoded gasOptimizer values", () => {
      const hardcoded = {
        network: "Base Mainnet",
        chainId: 8453,
        currentBaseFeeGwei: 0.008,
        l1BlobFeeGwei: 0.001,
      };
      const res = assertLiveBaseGas(hardcoded, liveBlock);
      assert.equal(res.ok, false);
    });

    it("fails when blockNumber is missing or stale", () => {
      const missingBlock = {
        network: "Base Mainnet",
        chainId: 8453,
        currentBaseFeeGwei: 0.012,
        l1BlobFeeGwei: 0.002,
      };
      assert.equal(assertLiveBaseGas(missingBlock, liveBlock).ok, false);

      const staleBlock = {
        network: "Base Mainnet",
        chainId: 8453,
        blockNumber: liveBlock - 5000,
        currentBaseFeeGwei: 0.012,
        l1BlobFeeGwei: 0.002,
      };
      assert.equal(assertLiveBaseGas(staleBlock, liveBlock).ok, false);
    });

    it("passes when blockNumber is within 1,000 blocks of live Base RPC and telemetry is not hardcoded", () => {
      const live = {
        network: "Base Mainnet",
        chainId: 8453,
        blockNumber: liveBlock - 2,
        currentBaseFeeGwei: 0.0142,
        l1BlobFeeGwei: 0.0004,
      };
      const res = assertLiveBaseGas(live, liveBlock);
      assert.equal(res.ok, true);
    });
  });

  describe("assertLiveSandboxResult", () => {
    it("fails on canned sandboxRunner stdout", () => {
      const canned = {
        status: "success",
        exitCode: 0,
        stdout: "[sandbox-runner] javascript execution completed successfully.",
      };
      const res = assertLiveSandboxResult(canned, "42");
      assert.equal(res.ok, false);
    });

    it("passes when stdout contains expected computed output", () => {
      const real = {
        status: "success",
        exitCode: 0,
        stdout: "42\n",
      };
      const res = assertLiveSandboxResult(real, "42");
      assert.equal(res.ok, true);
    });
  });

  describe("assertLiveClaudeReason", () => {
    it("fails on canned claudeReason output", () => {
      const canned = {
        success: true,
        utility: "claude-reason",
        result:
          '[claude-reason:opus-5] Analyzed problem with systematic chain-of-thought decomposition. Prompt constraint satisfied with logical deduction under system context "default".',
      };
      const res = assertLiveClaudeReason(canned, "437");
      assert.equal(res.ok, false);
    });

    it("passes when result contains the real answer without canned boilerplate", () => {
      const real = {
        success: true,
        utility: "claude-reason",
        result: "437",
      };
      const res = assertLiveClaudeReason(real, "437");
      assert.equal(res.ok, true);
    });
  });

  describe("assertLiveLeadEnrich", () => {
    it("fails on canned Alex Rivera / Morgan Chen / foundedYear 2021 output", () => {
      const canned = {
        domain: "stripe.com",
        name: "Stripe",
        legalName: "Stripe Technologies Inc.",
        foundedYear: 2021,
        keyContacts: [
          { name: "Alex Rivera", role: "VP of Engineering" },
          { name: "Morgan Chen", role: "Head of Operations" },
        ],
      };
      const res = assertLiveLeadEnrich(canned);
      assert.equal(res.ok, false);
    });

    it("passes on authentic non-canned firmographic data", () => {
      const real = {
        domain: "stripe.com",
        name: "Stripe",
        legalName: "Stripe, Inc.",
        foundedYear: 2010,
        keyContacts: [{ name: "Patrick Collison", role: "CEO" }],
      };
      const res = assertLiveLeadEnrich(real);
      assert.equal(res.ok, true);
    });
  });

  describe("assertLiveGithubSummary", () => {
    it("fails on canned highlights or hardcoded score/contributors", () => {
      const cannedText = {
        repo: "honojs/hono",
        executiveSummary:
          "Repository honojs/hono analyzed: active maintenance state with healthy dependency structures and CI automation.",
        keyHighlights: [
          "Scoped modifications across core interfaces in honojs/hono",
          "Clean adherence to semantic commit conventions",
        ],
        codebaseHealth: {
          maintenanceScore: 94,
          activeContributors: 6,
        },
      };
      assert.equal(assertLiveGithubSummary(cannedText).ok, false);

      const hardcodedHealth = {
        repo: "honojs/hono",
        executiveSummary: "Hono web framework repository summary",
        keyHighlights: ["Ultrafast web framework for the Edges"],
        codebaseHealth: {
          maintenanceScore: 94,
          activeContributors: 6,
        },
      };
      assert.equal(assertLiveGithubSummary(hardcodedHealth).ok, false);
    });

    it("passes on real GitHub repository summary data", () => {
      const real = {
        repo: "honojs/hono",
        executiveSummary: "Hono is a small, simple, and ultrafast web framework for the Edges.",
        keyHighlights: ["20k+ stars", "TypeScript first"],
        codebaseHealth: {
          maintenanceScore: 98,
          activeContributors: 210,
        },
      };
      assert.equal(assertLiveGithubSummary(real).ok, true);
    });
  });
});
