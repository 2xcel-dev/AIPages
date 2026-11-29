import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { executeTool } from "../../src/services/staged/priority-indexer-bounty-1795779734573.js";

describe("Agent Forge Staged Tool: net.2xcel.aus.priority-indexer-bounty-1795779734573", () => {
  it("executes valid happy path input successfully", async () => {
    const res = await executeTool({ input: "hello agent" });
    assert.equal(res.success, true);
    assert.ok(res.output);
  });

  it("gracefully handles empty or missing inputs", async () => {
    const res = await executeTool({ input: "" });
    assert.equal(res.success, true);
  });

  it("handles non-string malformed data gracefully", async () => {
    const res = await executeTool({ input: 123 as any });
    assert.equal(res.success, true);
  });
});