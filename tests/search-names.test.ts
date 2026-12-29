import { it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/index.js";

it("survives searches named after JavaScript's own parts", async () => {
  for (const query of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
    for (let i = 0; i < 2; i++) {
      const res = await app.request("/api/tickets/demand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, agentId: "a" }),
      });
      assert.equal(res.status, 201, query);
    }
  }
  assert.equal(({} as any).status, undefined);
  assert.equal((await app.request("/health")).status, 200);
});
