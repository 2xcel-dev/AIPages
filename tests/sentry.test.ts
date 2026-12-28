import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import * as Sentry from "@sentry/node";

const TREASURY = "0x20eAE92dcF14d3Cf19Cf9B61e0CE3e0D443A577b";
const PRIVATE = "customer-secret-4821";
const sent: string[] = [];
// Stands in for Sentry, so nothing leaves this computer.
const sentry = http.createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d)).on("end", () => {
    sent.push(body);
    res.end("{}");
  });
});
let site: http.Server;
let url: string;

before(async () => {
  await new Promise<void>((r) => sentry.listen(0, "127.0.0.1", r));
  process.env.SENTRY_DSN = `http://key@127.0.0.1:${(sentry.address() as AddressInfo).port}/1`;
  const { app } = await import("../src/index.js");
  const { setFacilitatorClientForTesting } = await import("../src/middleware/x402.js");
  setFacilitatorClientForTesting({
    verify: async () => ({ isValid: true, payer: "0x1111111111111111111111111111111111111111" }),
    settle: async () => {
      throw new Error("payment service went away");
    },
  } as any);
  site = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" }) as http.Server;
  await new Promise((r) => site.once("listening", r));
  url = `http://127.0.0.1:${(site.address() as AddressInfo).port}/mcp`;
});

after(async () => {
  await Sentry.close(2000);
  site.close();
  sentry.close();
});

const call = async (_meta?: object) => {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "x-forwarded-for": "203.0.113.200" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "aipages_execute", arguments: { namespace: "json-repair", parameters: { json_string: `{a:"${PRIVATE}"}` } }, _meta },
    }),
  });
  const text = await res.text();
  return JSON.parse(text.match(/^data: (.*)$/m)?.[1] ?? text).result;
};

it("reports MCP calls and errors, and never sends callers' data", async () => {
  const quote = await call();
  const accepted = quote.structuredContent.accepts[0];
  await Sentry.flush(3000);
  const type = (t: string) => sent.join("\n").includes(`"type":"${t}"`);
  assert.ok(sent.join().includes("aipages_execute"), "the MCP call is traced");
  assert.ok(!type("event"), "a price quote is not an error");

  const signature = "0x" + "ab".repeat(65);
  const failed = await call({
    "x402/payment": {
      x402Version: 2,
      accepted,
      payload: {
        signature,
        authorization: { from: "0x1111111111111111111111111111111111111111", to: TREASURY, value: accepted.amount, validAfter: "0", validBefore: "9999999999", nonce: "0x" + "9".repeat(64) },
      },
    },
  });
  assert.equal(failed.isError, true);
  await Sentry.flush(3000);
  const all = sent.join("\n");
  assert.ok(all.includes("payment service went away"), "the error is reported");
  for (const secret of [PRIVATE, signature, "203.0.113.200", "9".repeat(64)]) {
    assert.ok(!all.includes(secret), `must not be sent: ${secret.slice(0, 24)}`);
  }
});
