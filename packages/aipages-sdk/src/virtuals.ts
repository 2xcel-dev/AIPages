/**
 * Virtuals Protocol (GAME SDK & Agent Commerce Protocol) Adapter for AIPages
 * (packages/aipages-sdk/src/virtuals.ts)
 *
 * Exposes AIPages tool discovery and Base Mainnet execution capabilities
 * as executable Virtuals GAME Functions for autonomous Virtuals agent workers.
 */

import { AIPagesClient } from "./client.js";
import type { AIPagesClientOptions } from "./types.js";

export interface VirtualsFunctionDefinition {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, any>;
    required: string[];
  };
  execute: (args: Record<string, any>) => Promise<string>;
}

export function createVirtualsAIPagesWorker(options: AIPagesClientOptions = {}): {
  name: string;
  description: string;
  functions: VirtualsFunctionDefinition[];
} {
  const client = new AIPagesClient(options);

  return {
    name: "aipages_commerce_gateway",
    description: "Virtuals Agent Commerce Protocol (ACP) adapter for discovering and invoking verified AIPages micro-tools on Base Mainnet.",
    functions: [
      {
        name: "virtuals_search_tools",
        description: "Search 3072-dimensional AIPages registry for tools matching specific operational needs.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "Search query or task requirements" },
            limit: { type: "number", description: "Max results to return (1-10)" },
          },
          required: ["query"],
        },
        execute: async (args: Record<string, any>) => {
          const results = await client.search(args.query || "", args.limit || 5);
          return JSON.stringify(results);
        },
      },
      {
        name: "virtuals_execute_tool",
        description: "Execute an AIPages tool using Base Mainnet USDC x402 payment settlement or sandbox testing.",
        parameters: {
          type: "object",
          properties: {
            namespace: { type: "string", description: "Tool namespace identifier" },
            payload: { type: "object", description: "Execution input payload" },
            playgroundTest: { type: "boolean", description: "Set true for sandbox testing without payment" },
          },
          required: ["namespace", "payload"],
        },
        execute: async (args: Record<string, any>) => {
          const res = await client.invoke(args.namespace, args.payload || {}, { playgroundTest: Boolean(args.playgroundTest) });
          return JSON.stringify(res);
        },
      },
    ],
  };
}
