/**
 * ElizaOS Plugin Adapter for AIPages (packages/aipages-sdk/src/elizaos.ts)
 *
 * Allows ElizaOS agent swarms to discover, evaluate, and invoke AIPages MCP tools
 * with zero-friction sandbox testing and Base Mainnet x402 USDC micro-settlement.
 */

import { AIPagesClient } from "./client.js";
import type { AIPagesClientOptions, ToolRecord } from "./types.js";

export interface ElizaAction {
  name: string;
  similes: string[];
  description: string;
  validate: (runtime: any, message: any, state?: any) => Promise<boolean> | boolean;
  handler: (runtime: any, message: any, state?: any, options?: any, callback?: any) => Promise<boolean>;
  examples: Array<Array<{ user: string; content: { text: string } }>>;
}

export interface ElizaProvider {
  get: (runtime: any, message: any, state?: any) => Promise<string>;
}

export interface ElizaPlugin {
  name: string;
  description: string;
  actions: ElizaAction[];
  providers: ElizaProvider[];
}

export function createElizaAIPagesPlugin(options: AIPagesClientOptions = {}): ElizaPlugin {
  const client = new AIPagesClient(options);

  const searchAction: ElizaAction = {
    name: "SEARCH_AIPAGES_TOOLS",
    similes: ["FIND_AGENT_TOOL", "LOOKUP_MCP_TOOL", "DISCOVER_AIPAGES_UTILITY"],
    description: "Semantically queries AIPages for verified autonomous agent tools and utilities.",
    validate: async () => true,
    handler: async (_runtime, message, _state, _options, callback) => {
      try {
        const query = message?.content?.text || "";
        const tools = await client.search(query, 5);
        const text = tools.length > 0
          ? `Found ${tools.length} AIPages tools:\n` + tools.map((t: ToolRecord) => `- ${t.name} (${t.namespace}): ${t.description}`).join("\n")
          : `No matching AIPages tools found for "${query}".`;
        if (callback) callback({ text, content: { tools } });
        return true;
      } catch (err: any) {
        if (callback) callback({ text: `Failed to search AIPages: ${err.message}` });
        return false;
      }
    },
    examples: [
      [
        { user: "{{user1}}", content: { text: "Find me an anti-bot scraper tool on AIPages" } },
        { user: "{{agent}}", content: { text: "Found 1 AIPages tool: Browser Stealth Scraper (net.2xcel.aus.browser-stealth)" } },
      ],
    ],
  };

  const invokeAction: ElizaAction = {
    name: "INVOKE_AIPAGES_TOOL",
    similes: ["RUN_AIPAGES_TOOL", "CALL_AUS_SERVICE", "EXECUTE_AGENT_TOOL"],
    description: "Invokes an AIPages tool by namespace with payload and Base USDC x402 settlement.",
    validate: async () => true,
    handler: async (_runtime, message, _state, options, callback) => {
      try {
        const namespace = options?.namespace || message?.content?.namespace;
        const payload = options?.payload || message?.content?.payload || {};
        const playgroundTest = options?.playgroundTest ?? false;

        const result = await client.invoke(namespace, payload, { playgroundTest });
        if (callback) callback({ text: `Execution result for ${namespace}: ${JSON.stringify(result)}`, content: result });
        return true;
      } catch (err: any) {
        if (callback) callback({ text: `Execution failed for ${options?.namespace}: ${err.message}` });
        return false;
      }
    },
    examples: [
      [
        { user: "{{user1}}", content: { text: "Sanitize this input using net.2xcel.aus.schema-sanitizer" } },
        { user: "{{agent}}", content: { text: "Execution result: { \"ok\": true, \"sanitized\": \"...\" }" } },
      ],
    ],
  };

  const toolRegistryProvider: ElizaProvider = {
    get: async () => {
      try {
        const canonical = await client.listCanonical();
        return `AIPages Verified Fleet Available: ${canonical.map((t) => `${t.name} (${t.namespace})`).join(", ")}`;
      } catch {
        return "AIPages Fleet: Available via https://aipages.tech";
      }
    },
  };

  return {
    name: "aipages",
    description: "AIPages 3072-dim Vector Tool Discovery and Base Mainnet x402 Execution Gateway",
    actions: [searchAction, invokeAction],
    providers: [toolRegistryProvider],
  };
}
