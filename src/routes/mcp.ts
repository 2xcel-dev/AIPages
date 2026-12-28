/**
 * MCP over the web: POST /mcp
 *
 * Offers the same three tools as the installable @aipages/mcp package. Every call is passed to the
 * normal HTTP routes, so prices, payment checks and "charge only on success" stay in one place.
 * Payment wire format: https://github.com/coinbase/x402/blob/main/specs/transports-v2/mcp.md
 */
import { createHash } from "node:crypto";
import * as Sentry from "@sentry/node";
import type { Context } from "hono";
import {
  McpServer,
  createMcpHandler,
  fromJsonSchema,
  originValidationResponse,
  type CallToolResult,
} from "@modelcontextprotocol/server";
import { config } from "../config.js";
import { CANONICAL_AUS_TOOLS } from "../data/ausTools.js";
import { tokenBucket } from "../rate-limit.js";

type Dispatch = (req: Request) => Response | Promise<Response>;
type Json = Record<string, any>;

const PAYMENT = "x402/payment";
const PAYMENT_RESPONSE = "x402/payment-response";
const ALLOWED_ORIGINS = ["aipages.tech", "www.aipages.tech"];

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const toBase64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64");
const fromBase64 = (v: string) => JSON.parse(Buffer.from(v, "base64").toString("utf-8")) as Json;

function result(data: Json, extra: Partial<CallToolResult> = {}): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data, ...extra };
}

function buildServer(call: (path: string, init?: RequestInit) => Promise<Response>): McpServer {
  const server = Sentry.wrapMcpServerWithSentry(new McpServer({ name: "aipages", version: "1.0.0" }));

  server.registerTool(
    "aipages_search",
    {
      description: "Find a tool by describing the job in plain words. Free.",
      inputSchema: fromJsonSchema<{ query: string; limit?: number }>({
        type: "object",
        properties: {
          query: { type: "string", minLength: 1, description: "What you need the tool to do." },
          limit: { type: "integer", minimum: 1, maximum: 50, description: "Most results to return. Default 5." },
        },
        required: ["query"],
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ query, limit = 5 }) => {
      const res = await call(`/search?${new URLSearchParams({ q: query, limit: String(limit) })}`);
      return result((await res.json()) as Json, { isError: !res.ok });
    },
  );

  server.registerTool(
    "aipages_list",
    {
      description: "List every working AIPages tool with its price and input schema. Free.",
      inputSchema: fromJsonSchema<Json>({ type: "object", properties: {} }),
      annotations: { readOnlyHint: true },
    },
    async () =>
      result({
        tools: CANONICAL_AUS_TOOLS.filter((t) => t.status === "active").map((t) => ({
          namespace: t.namespace,
          description: t.description,
          priceUsdc: t.pricing?.costPerCall ?? 0,
          inputSchema: t.schema,
        })),
      }),
  );

  server.registerTool(
    "aipages_execute",
    {
      description:
        `Run one tool. A paid tool answers with its price until the call carries a signed x402 payment in _meta["${PAYMENT}"]. Failed calls are not charged.`,
      inputSchema: fromJsonSchema<{ namespace: string; parameters?: Json }>({
        type: "object",
        properties: {
          namespace: { type: "string", minLength: 1, description: "Tool namespace, for example net.2xcel.aus.json-repair." },
          parameters: { type: "object", description: "Input that matches the tool's schema." },
        },
        required: ["namespace"],
      }),
    },
    async ({ namespace, parameters = {} }, ctx) => {
      const post = (headers: Record<string, string> = {}) =>
        call(`/tool/${encodeURIComponent(namespace)}`, {
          method: "POST",
          headers: { "content-type": "application/json", ...headers },
          body: JSON.stringify(parameters),
        });

      const payment = ctx.mcpReq._meta?.[PAYMENT];
      const res = await post(isObject(payment) ? { "PAYMENT-SIGNATURE": toBase64(payment) } : {});
      const body = (await res.json()) as Json;

      if (res.status === 402) {
        // A refused or failed payment may come back without the price, so ask for a fresh quote.
        const header = res.headers.get("payment-required") ?? (await post()).headers.get("payment-required");
        if (header) {
          const { x402Version, resource, accepts, extensions } = fromBase64(header);
          return result(
            { x402Version, error: body.description ?? body.message ?? body.error, resource, accepts, extensions },
            { isError: true },
          );
        }
      }

      const receipt = res.headers.get("payment-response");
      return result(body, {
        isError: !res.ok,
        ...(res.ok && receipt ? { _meta: { [PAYMENT_RESPONSE]: fromBase64(receipt) } } : {}),
      });
    },
  );

  return server;
}

/** `dispatch` is the site's own request handler. */
export function createMcpRoute(dispatch: Dispatch) {
  const handler = createMcpHandler(
    ({ requestInfo }) => {
      const origin = new URL(requestInfo!.url).origin;
      const ip = clientIp(requestInfo!);
      // Without this, every web caller would share one speed limit and one abuse record.
      const agentId = `mcp-${createHash("sha256").update(ip).digest("hex").slice(0, 16)}`;
      return buildServer(async (path, init) =>
        dispatch(
          new Request(origin + path, {
            ...init,
            headers: { accept: "application/json", "x-agent-id": agentId, "x-forwarded-for": ip, ...init?.headers },
          }),
        ),
      );
    },
    { maxRequestBodySize: config.maxRequestBytes },
  );

  return async (c: Context): Promise<Response> => {
    const req = c.req.raw;
    const rejected = originValidationResponse(req, ALLOWED_ORIGINS);
    if (rejected) return rejected;

    const limit = tokenBucket(`mcp:${clientIp(req)}`, 60, 60_000);
    if (!limit.allowed) {
      return c.json({ error: "Too many requests. The limit is 60 a minute." }, 429, {
        "Retry-After": String(limit.retryAfterSec || 1),
      });
    }
    return handler.fetch(req);
  };
}

function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
}
