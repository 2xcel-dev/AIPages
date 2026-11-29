/**
 * Virtuals Protocol (GAME SDK & Agent Commerce Protocol) Adapter for AIPages
 * (packages/aipages-sdk/src/virtuals.ts)
 *
 * Exposes AIPages tool discovery and Base Mainnet execution capabilities
 * as executable Virtuals GAME Functions for autonomous Virtuals agent workers.
 */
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
export declare function createVirtualsAIPagesWorker(options?: AIPagesClientOptions): {
    name: string;
    description: string;
    functions: VirtualsFunctionDefinition[];
};
//# sourceMappingURL=virtuals.d.ts.map