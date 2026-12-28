/** Payment safety: one payment buys one call, and nobody pays for nothing. */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { encodeAbiParameters, encodeEventTopics, parseAbiItem } from "viem";
import { app as site } from "../src/index.js";
import {
  EXPECTED_RECIPIENT, USDC_CONTRACT_BASE, FileBackedReplayStore, MongoReplayStore, getReplayStore, setReplayStore,
  setFacilitatorClientForTesting, setReceiptGetterForTesting, x402PaymentMiddleware, type ReplayStore,
} from "../src/middleware/x402.js";

const PAYER = "0x1111111111111111111111111111111111111111";
const FREE = "/api/invoke/net.2xcel.aus.schema-sanitizer";
const PAID = "/api/invoke/net.2xcel.aus.json-repair";
const PAID_BODY = { json_string: '{"a": 1,}' };
const original = getReplayStore();
let count = Date.now();
const newHash = () => `0x${(count++).toString(16).padStart(64, "0")}`;
const slow = <T>(value: T) => new Promise<T>((r) => setTimeout(() => r(value), 15));

const signed = (nonce = newHash()) =>
  Buffer.from(JSON.stringify({
    x402Version: 2,
    payload: { signature: "0xab", authorization: { from: PAYER, to: EXPECTED_RECIPIENT, value: "250000", nonce } },
  })).toString("base64");

const transfer = (units: bigint) => async () => ({
  status: "success",
  blockNumber: 1n,
  logs: [{
    address: USDC_CONTRACT_BASE,
    topics: encodeEventTopics({
      abi: [parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)")],
      eventName: "Transfer",
      args: { from: PAYER, to: EXPECTED_RECIPIENT },
    }),
    data: encodeAbiParameters([{ type: "uint256" }], [units]),
  }],
});

let runs = 0;
function shop(status = 200) {
  runs = 0;
  const app = new Hono();
  app.use("/paid", async (c, next) => { c.set("x402.requiredAmountUnits" as never, 250000n as never); await next(); });
  app.use("/paid", x402PaymentMiddleware);
  app.post("/paid", async (c) => { runs++; await slow(0); return c.json({ delivered: true }, status as 200); });
  return (headers: Record<string, string>) => app.request("/paid", { method: "POST", headers });
}
const post = (path: string, headers: Record<string, string>, body: object) =>
  site.request(path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

describe("payment review", () => {
  afterEach(() => {
    setFacilitatorClientForTesting(null);
    setReceiptGetterForTesting(null);
    setReplayStore(original);
  });

  it("one transfer sent twice at the same moment buys one call", async () => {
    const used = new Set<string>();
    setReplayStore({ has: (h) => slow(used.has(h)), add: async (h: string) => !used.has(h) && !!used.add(h), clear: async () => {} } as ReplayStore);
    setReceiptGetterForTesting(transfer(250000n));
    const pay = shop();
    const hash = newHash();
    const res = await Promise.all([pay({ "x-payment-receipt": hash }), pay({ "x-payment-receipt": hash })]);
    assert.deepEqual(res.map((r) => r.status).sort(), [200, 402]);
    assert.equal(runs, 1);
  });

  it("a transfer another server already accepted is not delivered again", async () => {
    setReplayStore({ has: async () => false, add: async () => false, clear: async () => {} } as unknown as ReplayStore);
    setReceiptGetterForTesting(transfer(250000n));
    const res = await shop()({ "x-payment-receipt": newHash() });
    assert.equal(res.status, 402);
    assert.ok(!(await res.text()).includes("delivered"));
  });

  it("the receipt from a signed payment cannot buy a second call", async () => {
    const tx = newHash();
    setFacilitatorClientForTesting({ verify: async () => ({ isValid: true }), settle: async () => ({ success: true, transaction: tx }) });
    setReceiptGetterForTesting(transfer(250000n));
    const pay = shop();
    assert.equal((await pay({ "PAYMENT-SIGNATURE": signed() })).status, 200);
    assert.equal((await pay({ "x-payment-receipt": tx })).status, 402);
  });

  it("one signed payment sent twice at the same moment runs the tool once", async () => {
    setFacilitatorClientForTesting({ verify: () => slow({ isValid: true }), settle: async () => ({ success: true, transaction: newHash() }) });
    const pay = shop();
    const payment = signed();
    const res = await Promise.all([pay({ "PAYMENT-SIGNATURE": payment }), pay({ "PAYMENT-SIGNATURE": payment })]);
    assert.deepEqual(res.map((r) => r.status).sort(), [200, 402]);
    assert.equal(runs, 1);
  });

  it("used payments are remembered for good", async () => {
    const made: unknown[] = [];
    const dropped: string[] = [];
    const store = new MongoReplayStore({
      createIndex: async (_k: unknown, o: unknown) => void made.push(o),
      dropIndex: async (n: string) => void dropped.push(n),
    } as never);
    await store.ensureIndexes();
    assert.ok(!JSON.stringify(made).includes("expireAfterSeconds"), "An expired record would let an old payment be reused");
    assert.deepEqual(dropped, ["consumedAt_1"]);
  });

  it("a repeat price notice shows the tool's real price", async () => {
    setReceiptGetterForTesting(transfer(10000n));
    const res = await shop()({ "x-payment-receipt": newHash() });
    assert.equal(res.status, 402);
    const body = (await res.json()) as any;
    assert.equal(body.accepts[0].amount, "250000");
    assert.equal(res.headers.get("X-Payment-Amount-Units"), "250000");
  });

  it("says 502, not pay again, when the payment service is down", async () => {
    const down = async () => { throw new Error("Facilitator returned HTTP 503: down"); };
    setFacilitatorClientForTesting({ verify: down, settle: down });
    const before = await shop()({ "PAYMENT-SIGNATURE": signed() });
    assert.equal(before.status, 502);
    assert.equal(runs, 0);

    setFacilitatorClientForTesting({ verify: async () => ({ isValid: true }), settle: down });
    const after = await shop()({ "PAYMENT-SIGNATURE": signed() });
    assert.equal(after.status, 502);
    assert.equal(after.headers.get("X-Payment-Settled"), "false");
    assert.ok(!(await after.text()).includes("delivered"));

    setFacilitatorClientForTesting({ verify: async () => { throw new Error("Facilitator /verify returned HTTP 400: bad payload"); }, settle: down });
    assert.equal((await shop()({ "PAYMENT-SIGNATURE": signed() })).status, 402);
  });

  it("never takes payment for a free tool", async () => {
    let charged = 0;
    setFacilitatorClientForTesting({ verify: async () => ({ isValid: true }), settle: async () => (charged++, { success: true, transaction: newHash() }) });
    const res = await post(FREE, { "PAYMENT-SIGNATURE": signed() }, { data: { a: 1 } });
    assert.equal(res.status, 200);
    assert.equal(charged, 0);
  });

  it("a real tool: paid call works, and a failed settlement carries no receipt", async () => {
    let asked = "";
    setFacilitatorClientForTesting({
      verify: async (_p, r) => ((asked = String(r.amount)), { isValid: true }),
      settle: async () => ({ success: true, transaction: newHash() }),
    });
    const ok = await post(PAID, { "PAYMENT-SIGNATURE": signed() }, PAID_BODY);
    assert.equal(ok.status, 200);
    assert.equal(asked, "100000");
    assert.equal(ok.headers.get("X-Payment-Settled"), "true");
    assert.ok(JSON.parse(Buffer.from(ok.headers.get("PAYMENT-RESPONSE")!, "base64").toString()).transaction);

    setFacilitatorClientForTesting({ verify: async () => ({ isValid: true }), settle: async () => ({ success: false, errorReason: "no_funds" }) });
    const bad = await post(PAID, { "PAYMENT-SIGNATURE": signed() }, PAID_BODY);
    assert.equal(bad.status, 402);
    assert.equal(bad.headers.get("PAYMENT-RESPONSE"), null);
    assert.equal(bad.headers.get("X-Payment-Settled"), "false");
  });

  it("does not charge when the input is bad", async () => {
    let charged = 0;
    setFacilitatorClientForTesting({ verify: async () => ({ isValid: true }), settle: async () => (charged++, { success: true }) });
    const res = await post(PAID, { "PAYMENT-SIGNATURE": signed() }, { json_string: "   " });
    assert.equal(res.status, 400);
    assert.equal(charged, 0);
    assert.equal(res.headers.get("X-Payment-Settled"), "false");
    assert.equal(res.headers.get("PAYMENT-RESPONSE"), null);
  });

  it("accepts a signed payment sent as plain JSON the same way", async () => {
    let charged = 0;
    setFacilitatorClientForTesting({ verify: async () => ({ isValid: true }), settle: async () => (charged++, { success: true, transaction: newHash() }) });
    const res = await post(PAID, { "X-PAYMENT": Buffer.from(signed(), "base64").toString() }, PAID_BODY);
    assert.equal(res.status, 200);
    assert.equal(charged, 1);
  });

  it("the file store reports a repeat", async () => {
    assert.ok(original instanceof FileBackedReplayStore);
    const hash = newHash();
    assert.equal(await original.add(hash), true);
    assert.equal(await original.add(hash), false);
  });
});
