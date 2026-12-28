import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { app } from "../src/index.js";
import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";
import { setFacilitatorClientForTesting } from "../src/middleware/x402.js";

const TREASURY = "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b";
const PAYER = "0x1111111111111111111111111111111111111111";
const TX = "0x" + "cd".repeat(32);
let nextIp = 1;

async function connect(era: "legacy" | "modern" = "modern") {
  const ip = `203.0.113.${nextIp++}`; // each test gets its own speed limit
  const client = new Client(
    { name: "test", version: "1.0.0" },
    { versionNegotiation: { mode: era === "modern" ? { pin: "2026-07-28" } : "legacy" } },
  );
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
      requestInit: { headers: { "x-forwarded-for": ip } },
      fetch: async (url, init) => app.fetch(new Request(url, init)),
    }),
  );
  return client;
}

const run = (client: Client, slug: string, parameters: object, payment?: object) =>
  client.callTool({
    name: "aipages_execute",
    arguments: { namespace: slug, parameters },
    ...(payment ? { _meta: { "x402/payment": payment } } : {}),
  }) as Promise<any>;

function sign(accepted: any, nonce: string) {
  return {
    x402Version: 2,
    accepted,
    payload: {
      signature: "0x" + "ab".repeat(65),
      authorization: { from: PAYER, to: TREASURY, value: accepted.amount, validAfter: "0", validBefore: "9999999999", nonce: "0x" + nonce.repeat(64) },
    },
  };
}

/** Stand-in payment service. Like the real one, it refuses to collect the same signed payment twice. */
function fakeFacilitator(opts: { settle?: boolean } = {}) {
  const seen = { verify: 0, settle: 0, amounts: [] as string[] };
  const used = new Set<string>();
  setFacilitatorClientForTesting({
    async verify(payload: any, req: any) {
      seen.verify++;
      seen.amounts.push(req.amount);
      return used.has(payload.payload.authorization.nonce)
        ? { isValid: false, invalidReason: "nonce_already_used" }
        : { isValid: true, payer: PAYER };
    },
    async settle(payload: any) {
      seen.settle++;
      if (opts.settle === false) return { success: false, errorReason: "insufficient_funds" } as any;
      used.add(payload.payload.authorization.nonce);
      return { success: true, transaction: TX, network: "eip155:8453", payer: PAYER };
    },
  });
  return seen;
}

describe("web MCP at /mcp", () => {
  afterEach(() => setFacilitatorClientForTesting(null));

  for (const era of ["modern", "legacy"] as const) {
    it(`greets ${era} clients and offers the three tools`, async () => {
      const client = await connect(era);
      assert.equal(client.getProtocolEra(), era);
      const { tools } = await client.listTools();
      assert.deepEqual(tools.map((t) => t.name).sort(), ["aipages_execute", "aipages_list", "aipages_search"]);
    });
  }

  it("lists working tools only, at their real prices", async () => {
    const res: any = await (await connect()).callTool({ name: "aipages_list", arguments: {} });
    const working = CANONICAL_AUS_TOOLS.filter((t) => t.status === "active");
    assert.deepEqual(
      res.structuredContent.tools.map((t: any) => [t.namespace, t.priceUsdc]),
      working.map((t) => [t.namespace, t.pricing!.costPerCall]),
    );
    assert.ok(!JSON.stringify(res).includes("sandbox-runner"));
  });

  it("searches", async () => {
    const res: any = await (await connect()).callTool({ name: "aipages_search", arguments: { query: "repair broken json" } });
    assert.ok(!res.isError);
    assert.ok(res.structuredContent.results.some((t: any) => t.namespace === "net.2xcel.aus.json-repair"));
  });

  it("runs a free tool without payment", async () => {
    const res = await run(await connect(), "schema-sanitizer", { data: { a: 1 } });
    assert.ok(!res.isError);
    assert.equal(res.structuredContent.status, "success");
    assert.equal(res._meta?.["x402/payment-response"], undefined);
  });

  it("quotes the price as x402 asks, in both places", async () => {
    const res = await run(await connect(), "json-repair", { json_string: "{a:1}" });
    assert.equal(res.isError, true);
    const quote = res.structuredContent;
    assert.deepEqual(JSON.parse(res.content[0].text), quote);
    assert.equal(quote.x402Version, 2);
    assert.equal(quote.accepts[0].amount, "100000");
    assert.equal(quote.accepts[0].network, "eip155:8453");
    assert.equal(quote.accepts[0].payTo, TREASURY);
  });

  it("collects once, at the listed price, and returns the receipt", async () => {
    const seen = fakeFacilitator();
    const client = await connect();
    const quote = await run(client, "json-repair", { json_string: "{a:1}" });
    const payment = sign(quote.structuredContent.accepts[0], "1");
    const res = await run(client, "json-repair", { json_string: "{a:1}" }, payment);
    assert.ok(!res.isError, res.content[0].text);
    assert.deepEqual(res.structuredContent.result.parsed, { a: 1 });
    assert.equal(res._meta["x402/payment-response"].success, true);
    assert.equal(res._meta["x402/payment-response"].transaction, TX);
    assert.deepEqual(seen, { verify: 1, settle: 1, amounts: ["100000"] });

    const again = await run(client, "json-repair", { json_string: "{a:1}" }, payment);
    assert.equal(again.isError, true, "The same payment must not work twice");
    assert.equal(again.structuredContent.result, undefined);
    assert.equal(seen.settle, 1);
  });

  it("does not charge when the tool fails", async () => {
    const seen = fakeFacilitator();
    const client = await connect();
    const quote = await run(client, "json-repair", { json_string: "{a:1}" });
    const res = await run(client, "json-repair", { json_string: "   " }, sign(quote.structuredContent.accepts[0], "2"));
    assert.equal(res.isError, true);
    assert.equal(res._meta?.["x402/payment-response"], undefined);
    assert.equal(seen.settle, 0);
  });

  it("holds back the result when collecting the payment fails", async () => {
    fakeFacilitator({ settle: false });
    const client = await connect();
    const quote = await run(client, "json-repair", { json_string: "{a:1}" });
    const res = await run(client, "json-repair", { json_string: "{a:1}" }, sign(quote.structuredContent.accepts[0], "3"));
    assert.equal(res.isError, true);
    assert.equal(res.structuredContent.accepts[0].amount, "100000");
    assert.ok(!JSON.stringify(res).includes("parsed"));
  });

  it("never asks payment for a switched-off tool", async () => {
    const res = await run(await connect(), "sandbox-runner", { code: "1" });
    assert.equal(res.isError, true);
    assert.equal(res.structuredContent.error, "tool_disabled");
    assert.equal(res.structuredContent.accepts, undefined);
  });

  it("blocks other websites, oversized requests and floods", async () => {
    const send = (headers: Record<string, string>, body = "{}") =>
      app.request("http://localhost/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body });
    assert.equal((await send({ origin: "https://evil.example", "x-forwarded-for": "198.51.100.1" })).status, 403);
    assert.equal((await send({ "x-forwarded-for": "198.51.100.2" }, JSON.stringify({ x: "a".repeat(1_100_000) }))).status, 413);
    let last = 0;
    for (let i = 0; i < 61; i++) last = (await send({ "x-forwarded-for": "198.51.100.3" })).status;
    assert.equal(last, 429);
  });
});
