/**
 * ElizaOS Plugin Adapter for AIPages (packages/aipages-sdk/src/elizaos.ts)
 *
 * Allows ElizaOS agent swarms to discover, evaluate, and invoke AIPages MCP tools
 * with zero-friction sandbox testing and Base Mainnet x402 USDC micro-settlement.
 */
import type { AIPagesClientOptions } from "./types.js";
export interface ElizaAction {
    name: string;
    similes: string[];
    description: string;
    validate: (runtime: any, message: any, state?: any) => Promise<boolean> | boolean;
    handler: (runtime: any, message: any, state?: any, options?: any, callback?: any) => Promise<boolean>;
    examples: Array<Array<{
        user: string;
        content: {
            text: string;
        };
    }>>;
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
export declare function createElizaAIPagesPlugin(options?: AIPagesClientOptions): ElizaPlugin;
//# sourceMappingURL=elizaos.d.ts.map