/** Runs against a throwaway MongoDB in CI. Uses its own variable so it can never reach the live database. */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { MongoClient } from "mongodb";
import { MongoToolStore } from "../src/db.js";
import { MongoReplayStore } from "../src/middleware/x402.js";
import { syncCanonicalAusTools } from "../src/index.js";
import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";

const uri = process.env.TEST_MONGODB_URI;

describe("MongoDB store", { skip: uri ? false : "TEST_MONGODB_URI is not set" }, () => {
  let store: MongoToolStore;
  let client: MongoClient;
  const tool = (namespace: string, extra: object = {}) =>
    ({
      namespace, name: namespace, description: "d", schema: { type: "object" }, connectionType: "http",
      embedding: [0.5, 0.5], healthStatus: "unknown", status: "active", updatedAt: new Date(), ...extra,
    }) as any;

  before(async () => {
    store = new MongoToolStore(uri!);
    await store.connect();
    client = store.getClient();
    await client.db().collection("tools").deleteMany({});
  });
  after(async () => {
    await store.close();
  });

  it("lets only one of many simultaneous submissions take a name", async () => {
    const wins = await Promise.all(Array.from({ length: 10 }, () => store.insertIfNew(tool("com.example.race"))));
    assert.equal(wins.filter(Boolean).length, 1);
  });

  it("hides held and rejected tools from lists unless they are asked for", async () => {
    await store.upsert(tool("com.example.held", { status: "pending" }));
    await store.upsert(tool("com.example.no", { status: "rejected" }));
    assert.deepEqual((await store.list()).map((t) => t.namespace), ["com.example.race"]);
    assert.deepEqual((await store.list({ status: "pending" })).map((t) => t.namespace), ["com.example.held"]);
  });

  it("startup updates old listings in place, switches off tools with no code, and keeps the rest", async () => {
    const [first, second] = CANONICAL_AUS_TOOLS.filter((t) => t.status === "active");
    const sandbox = CANONICAL_AUS_TOOLS.find((t) => t.status === "inactive")!;
    for (const t of CANONICAL_AUS_TOOLS) await store.upsert(tool(t.namespace, t));
    const checked = new Date("2026-12-01T00:00:00Z");
    await store.upsert(tool(first.namespace, { ...first, schema: {}, healthStatus: "active", lastChecked: checked }));
    await store.upsert(tool(second.namespace, { ...second, status: "rejected" }));
    await store.upsert(tool(sandbox.namespace, { ...sandbox, status: "active" }));
    await store.upsert(tool("net.2xcel.aus.settlement-audit", { isFirstParty: true }));

    assert.equal(await syncCanonicalAusTools(store), 3);
    const raw = (namespace: string) => client.db().collection("tools").findOne({ namespace });
    const updated = (await raw(first.namespace))!;
    assert.deepEqual(updated.schema, first.schema);
    assert.deepEqual(updated.embedding, [0.5, 0.5], "the search data must survive");
    assert.equal(updated.healthStatus, "active");
    assert.deepEqual(updated.lastChecked, checked);
    assert.equal((await raw(second.namespace))!.status, "rejected");
    assert.equal((await raw(sandbox.namespace))!.status, "inactive");
    const off = (await raw("net.2xcel.aus.settlement-audit"))!;
    assert.equal(off.status, "inactive");
    assert.deepEqual(off.embedding, [0.5, 0.5]);
    assert.equal((await raw("com.example.race"))!.status, "active");
    assert.equal(await syncCanonicalAusTools(store), 0, "a second start changes nothing");
  });

  it("drops the 90-day rule, keeps old payments, and accepts each payment once", async () => {
    const used = client.db().collection("consumed_tx_hashes");
    await used.deleteMany({});
    await used.createIndex({ consumedAt: 1 }, { expireAfterSeconds: 90 * 86400 });
    await used.insertOne({ txHash: "0xold", consumedAt: new Date() });

    const replay = new MongoReplayStore(used as any);
    await replay.ensureIndexes();
    await replay.ensureIndexes();
    const indexes = await used.indexes();
    assert.ok(!indexes.some((i) => i.expireAfterSeconds !== undefined), "nothing may delete used payments");
    assert.ok(indexes.some((i) => i.key.txHash === 1 && i.unique));
    assert.equal(await replay.add("0xOLD"), false);

    const wins = await Promise.all(Array.from({ length: 20 }, () => replay.add("0xnew")));
    assert.equal(wins.filter(Boolean).length, 1, "one payment buys one result");
  });

  it("search leaves out held tools and still fills the page", async () => {
    const tools = client.db().collection("tools");
    await tools.createSearchIndex({
      name: "vector_index",
      type: "vectorSearch",
      definition: { fields: [{ type: "vector", path: "embedding", numDimensions: 2, similarity: "cosine" }] },
    });
    let found: string[] = [];
    // The index is built in the background.
    for (let i = 0; i < 60 && found.length === 0; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      found = (await store.search([0.5, 0.5], 5).catch(() => [])).map((r) => r.namespace);
    }
    assert.equal(found.length, 5);
    assert.ok(!found.includes("com.example.held") && !found.includes("com.example.no"));
  });
});
