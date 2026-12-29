/** Ledger: every collected payment is one line, never two, never none, and only the owner can read it. */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { encodeAbiParameters, encodeEventTopics, parseAbiItem } from "viem";
import { app as site } from "../src/index.js";
import { FileLedger, MongoLedger, getLedger, ledgerCsv, setLedger, type LedgerEntry } from "../src/ledger.js";
import {
  EXPECTED_RECIPIENT, USDC_CONTRACT_BASE, setFacilitatorClientForTesting, setReceiptGetterForTesting,
} from "../src/middleware/x402.js";

const PAYER = "0x1111111111111111111111111111111111111111";
const TOOL = "net.2xcel.aus.json-repair";
const KEY = "test-ledger-key-0123456789-0123456789";
let count = Date.now();
const newHash = () => `0x${(count++).toString(16).padStart(64, "0")}`;
let file = 0;
let filePath = "";

const buy = (headers: Record<string, string>, body: object = { json_string: '{"a": 1,}' }, agent = "ledger-test") =>
  site.request(`/api/invoke/${TOOL}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Agent-ID": agent, ...headers },
    body: JSON.stringify(body),
  });
const signed = (nonce = newHash()) => ({
  "PAYMENT-SIGNATURE": Buffer.from(JSON.stringify({
    x402Version: 2,
    payload: { signature: "0xab", authorization: { from: PAYER, to: EXPECTED_RECIPIENT, value: "100000", nonce } },
  })).toString("base64"),
});
const payService = (settle: () => Promise<any>) =>
  setFacilitatorClientForTesting({ verify: async () => ({ isValid: true, payer: PAYER }), settle });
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
const all = () => getLedger().list(new Date(0), 100_000);
const entry = (over: Partial<LedgerEntry> = {}): LedgerEntry => ({
  _id: newHash(), at: new Date(), type: "sale", tool: TOOL, amountUnits: "100000",
  payer: PAYER, payTo: EXPECTED_RECIPIENT, method: "signed", ...over,
});

describe("sales ledger", () => {
  beforeEach(() => {
    filePath = path.join(process.env.AIPAGES_DATA_DIR!, `ledger-${file++}.jsonl`);
    setLedger(new FileLedger(filePath));
    process.env.LEDGER_KEY = KEY;
  });
  afterEach(() => {
    setLedger(undefined);
    setFacilitatorClientForTesting(null);
    setReceiptGetterForTesting(null);
    delete process.env.LEDGER_KEY;
  });

  it("a signed payment is one line with the tool, amount, payer and hash", async () => {
    const tx = newHash();
    payService(async () => ({ success: true, transaction: tx, payer: PAYER }));
    assert.equal((await buy(signed())).status, 200);
    const [line, ...rest] = await all();
    assert.equal(rest.length, 0);
    assert.deepEqual({ ...line, at: 0 }, {
      _id: tx, at: 0, type: "sale", tool: TOOL, amountUnits: "100000",
      payer: PAYER, payTo: EXPECTED_RECIPIENT.toLowerCase(), method: "signed",
    });
  });

  it("a direct transfer records what really arrived, once, even when sent twice", async () => {
    setReceiptGetterForTesting(transfer(150000n));
    const receipt = { "x-payment-receipt": newHash() };
    const res = await Promise.all([buy(receipt), buy(receipt)]);
    assert.deepEqual(res.map((r) => r.status).sort(), [200, 402]);
    const lines = await all();
    assert.equal(lines.length, 1);
    assert.equal(lines[0].amountUnits, "150000");
    assert.equal(lines[0].method, "transfer");
  });

  it("nothing is written when no money was collected", async () => {
    payService(async () => ({ success: false, errorReason: "insufficient_funds" }));
    assert.equal((await buy(signed())).status, 402);
    payService(async () => ({ success: true, transaction: newHash() }));
    assert.equal((await buy(signed(), { json_string: "   " })).status, 400);
    assert.deepEqual(await all(), []);
  });

  it("300 payments at the same moment make 300 lines, and survive a restart", async () => {
    payService(async () => {
      await new Promise((r) => setTimeout(r, Math.random() * 20));
      return { success: true, transaction: newHash(), payer: PAYER };
    });
    const res = await Promise.all(Array.from({ length: 300 }, (_, i) => buy(signed(), undefined, `agent-${i}`)));
    assert.equal(res.filter((r) => r.status === 200).length, 300);
    const lines = await new FileLedger(filePath).list(new Date(0), 100_000);
    assert.equal(new Set(lines.map((l) => l._id)).size, 300);
    assert.equal(lines.reduce((sum, l) => sum + BigInt(l.amountUnits), 0n), 30_000_000n);
  });

  it("a broken ledger never costs the buyer their result, and leaves the line in the log", async (t) => {
    const log = t.mock.method(console, "error", () => {});
    setLedger({ add: async () => { throw new Error("database down"); }, list: async () => [] });
    const tx = newHash();
    payService(async () => ({ success: true, transaction: tx }));
    const res = await buy(signed());
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("X-Payment-Settled"), "true");
    assert.ok(log.mock.calls.some((c) => String(c.arguments[0]).includes("[ledger] NOT SAVED") && String(c.arguments[0]).includes(tx)));
  });

  it("the database version treats a repeat as already saved, and passes on other errors", async () => {
    const failing = (code: number) =>
      new MongoLedger({ insertOne: async () => { throw Object.assign(new Error("db"), { code }); } } as never);
    assert.equal(await failing(11000).add(entry()), false);
    await assert.rejects(failing(1).add(entry()));
  });

  it("the download needs the right key, and is off without a strong one", async () => {
    const get = (auth?: string, q = "") => site.request(`/api/ledger.csv${q}`, auth ? { headers: { Authorization: `Bearer ${auth}` } } : {});
    assert.equal((await get()).status, 401);
    assert.equal((await get("wrong")).status, 401);
    assert.equal((await get(undefined, `?key=${KEY}`)).status, 401);
    assert.equal((await get(KEY, "?since=nonsense")).status, 400);
    process.env.LEDGER_KEY = "short";
    assert.equal((await get("short")).status, 503);
    delete process.env.LEDGER_KEY;
    assert.equal((await get(KEY)).status, 503);
  });

  it("the download lists sales oldest first, from the date asked for", async () => {
    const day = (d: string) => new Date(`2026-12-${d}T00:00:00Z`);
    await getLedger().add(entry({ _id: "0xb", at: day("30"), amountUnits: "350000" }));
    await getLedger().add(entry({ _id: "0xa", at: day("29") }));
    const get = async (q = "") => (await site.request(`/api/ledger.csv${q}`, { headers: { Authorization: `Bearer ${KEY}` } })).text();
    const rows = (await get()).trim().split("\r\n");
    assert.equal(rows[0], "date_utc,type,tool,amount,currency,paid_by,paid_to,transaction,method");
    assert.equal(rows[1], `2026-12-29T00:00:00.000Z,sale,${TOOL},0.1,USDC,${PAYER},${EXPECTED_RECIPIENT},0xa,signed`);
    assert.ok(rows[2].includes(",0.35,USDC,"));
    assert.equal((await get("?since=2026-12-30T00:00:00Z")).trim().split("\r\n").length, 2);
  });

  it("text that looks like a formula cannot run in the sheet", () => {
    assert.ok(ledgerCsv([entry({ payer: '=HYPERLINK("x")' })]).includes(`"'=HYPERLINK(""x"")"`));
  });

  it("the download is not advertised to agents", async () => {
    for (const p of ["/api/openapi.json", "/llms.txt", "/llms-full.txt", "/mcp.json", "/sitemap.xml"]) {
      assert.ok(!(await (await site.request(p)).text()).includes("ledger.csv"), p);
    }
  });
});
