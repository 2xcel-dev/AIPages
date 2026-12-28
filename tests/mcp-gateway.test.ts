import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { CANONICAL_AUS_TOOLS } from "../src/data/ausTools.js";

describe("Unified MCP Proxy Gateway (@aipages/mcp-gateway)", () => {
  const gatewayBin = path.resolve(process.cwd(), "packages/mcp-gateway/bin/mcp-gateway.js");

  function sendRpc(requests: any[], env: Record<string, string> = {}): Promise<any[]> {
    return new Promise((resolve, reject) => {
      const child = spawn("node", [gatewayBin], {
        stdio: ["pipe", "pipe", "pipe"],
        env: { ...process.env, ...env },
      });

      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (chunk) => {
        stdout += chunk.toString();
      });

      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });

      child.on("close", (code) => {
        if (code !== 0 && stdout.trim() === "") {
          return reject(new Error(`Gateway exited with code ${code}: ${stderr}`));
        }

        const lines = stdout
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);

        const parsed = lines.map((l) => {
          try {
            return JSON.parse(l);
          } catch {
            return null;
          }
        }).filter(Boolean);

        resolve(parsed);
      });

      for (const req of requests) {
        child.stdin.write(JSON.stringify(req) + "\n");
      }

      setTimeout(() => {
        child.stdin.end();
      }, 500);
    });
  }

  it("handles initialize and responds with MCP protocol 2024-11-05", async () => {
    const responses = await sendRpc([
      { jsonrpc: "2.0", id: 1, method: "initialize" },
    ]);

    assert.ok(responses.length >= 1);
    const initRes = responses.find((r) => r.id === 1);
    assert.ok(initRes);
    assert.strictEqual(initRes.result.protocolVersion, "2024-11-05");
    assert.strictEqual(initRes.result.serverInfo.name, "aipages-mcp-gateway");
    assert.ok(initRes.result.capabilities.tools);
  });

  it("exposes aipages_search and aipages_execute in tools/list", async () => {
    const responses = await sendRpc([
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
    ]);

    assert.ok(responses.length >= 1);
    const listRes = responses.find((r) => r.id === 2);
    assert.ok(listRes);
    const toolNames = listRes.result.tools.map((t: any) => t.name);
    assert.ok(toolNames.includes("aipages_search"), "Must expose aipages_search");
    assert.ok(toolNames.includes("aipages_execute"), "Must expose aipages_execute");
    assert.ok(toolNames.includes("aipages_list"), "Must expose aipages_list");
  });

  it("executes aipages_search tool call returning matching tools", async () => {
    const responses = await sendRpc([
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "aipages_search",
          arguments: { query: "browser stealth" },
        },
      },
    ]);

    assert.ok(responses.length >= 1);
    const searchRes = responses.find((r) => r.id === 3);
    assert.ok(searchRes);
    assert.ok(!searchRes.isError);
    const text = searchRes.result.content[0].text;
    assert.ok(text.includes("browser"));
    assert.ok(text.includes("aipages_execute"));
  });

  it("executes aipages_list tool call returning canonical fleet", async () => {
    const responses = await sendRpc([
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name: "aipages_list",
          arguments: {},
        },
      },
    ]);

    assert.ok(responses.length >= 1);
    const listRes = responses.find((r) => r.id === 4);
    assert.ok(listRes);
    const text = listRes.result.content[0].text;
    assert.ok(text.includes("AIPages Autonomous Tool Fleet"));
  });

  it("lists exactly the callable tools at their real prices", async () => {
    const [res] = await sendRpc([
      { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "aipages_list", arguments: {} } },
    ]);
    const listed = JSON.parse(res.result.content[0].text).featuredTools.map((t: any) => `${t.namespace} ${t.pricing}`);
    const expected = CANONICAL_AUS_TOOLS.filter((t) => t.status === "active").map((t) => {
      const cost = t.pricing!.costPerCall;
      return `${t.namespace} ${cost === 0 ? "Free ($0.00)" : `$${cost.toFixed(2)} USDC`}`;
    });
    assert.deepEqual(listed.sort(), expected.sort());
  });

  it("never calls a tool free when search omits its price", async () => {
    const server = createServer((_req, res) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ results: [
        { namespace: "net.2xcel.aus.secret-scan", name: "secret_scan" },
        { namespace: "net.2xcel.aus.gas-optimizer", name: "gas_optimizer" },
        { namespace: "example.unknown", name: "unknown" },
      ] }));
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    try {
      const [res] = await sendRpc(
        [{ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "aipages_search", arguments: { query: "x" } } }],
        { AIPAGES_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` },
      );
      const prices = JSON.parse(res.result.content[0].text).tools.map((t: any) => t.pricing);
      assert.equal(prices[0], "$0.20 USDC");
      assert.equal(prices[1], "Free ($0.00)");
      assert.match(prices[2], /^Not listed/);
    } finally {
      server.close();
    }
  });

  it("offers a payment field on paid tools and no free test mode", async () => {
    const [res] = await sendRpc([{ jsonrpc: "2.0", id: 7, method: "tools/list" }]);
    const props = (name: string) => res.result.tools.find((t: any) => t.name === name).inputSchema.properties;
    assert.ok(props("json_repair").paymentReceipt);
    assert.equal(props("json_repair").testMode, undefined);
    assert.equal(props("gas_optimizer").paymentReceipt, undefined);
    assert.doesNotMatch(JSON.stringify(res.result.tools), /free sandbox/i);
  });

  it("reports one version everywhere", async () => {
    const [res] = await sendRpc([{ jsonrpc: "2.0", id: 8, method: "initialize" }]);
    const { version } = JSON.parse(readFileSync("packages/mcp-gateway/package.json", "utf8"));
    const manifest = JSON.parse(readFileSync("server.json", "utf8"));
    assert.deepEqual([res.result.serverInfo.version, manifest.version, manifest.packages[0].version], [version, version, version]);
  });
});
