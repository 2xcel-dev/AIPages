import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createElizaAIPagesPlugin } from "../src/elizaos.js";
import { createVirtualsAIPagesWorker } from "../src/virtuals.js";

describe("Ecosystem Hub Integration Providers", () => {
  test("creates compliant ElizaOS plugin with search and invoke actions", () => {
    const plugin = createElizaAIPagesPlugin();
    assert.equal(plugin.name, "aipages");
    assert.equal(plugin.actions.length, 2);
    assert.equal(plugin.actions[0].name, "SEARCH_AIPAGES_TOOLS");
    assert.equal(plugin.actions[1].name, "INVOKE_AIPAGES_TOOL");
    assert.equal(plugin.providers.length, 1);
  });

  test("creates compliant Virtuals Protocol worker with GAME action functions", () => {
    const worker = createVirtualsAIPagesWorker();
    assert.equal(worker.name, "aipages_commerce_gateway");
    assert.equal(worker.functions.length, 2);
    assert.equal(worker.functions[0].name, "virtuals_search_tools");
    assert.equal(worker.functions[1].name, "virtuals_execute_tool");
  });
});
