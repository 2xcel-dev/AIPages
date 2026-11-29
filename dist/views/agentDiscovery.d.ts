import { type Tool } from "../types.js";
/**
 * Generate an authoritative Model Context Protocol (MCP) discovery manifest
 * published at GET /mcp.json and GET /.well-known/mcp.json.
 *
 * Compatible with:
 * - AIPages authoritative manifest parser (parseMcpManifest in src/manifest.ts)
 * - Claude Desktop, Cursor (.cursor/mcp.json), Cline, and standard MCP clients
 */
export declare function generateMcpManifest(tools: Tool[], baseUrl?: string): {
    schemaVersion: string;
    name: string;
    version: string;
    description: string;
    url: string;
    transport: string;
    discoveryEndpoints: {
        search: string;
        tools: string;
        capabilities: string;
        openapi: string;
        llmsTxt: string;
        llmsFullTxt: string;
        x402Manifest: string;
        agentCard: string;
        webMcpActions: string;
        agentPermissions: string;
        syndicationFeed: string;
        jobs: string;
        jobsStream: string;
    };
    mcpServers: {
        "aipages-registry": {
            name: string;
            description: string;
            url: string;
            type: string;
        };
        "aipages-gateway": {
            name: string;
            description: string;
            url: string;
            type: string;
        };
    };
    tools: ({
        name: string;
        namespace: string;
        description: string;
        transport: string;
        endpointUrl: string;
        inputSchema: {
            type: string;
            properties: {
                q: {
                    type: string;
                    description: string;
                };
                limit: {
                    type: string;
                    minimum: number;
                    maximum: number;
                    default: number;
                    description: string;
                };
                query?: undefined;
                bountyUsdc?: undefined;
                callerAddress?: undefined;
                callbackUrl?: undefined;
                ticketId?: undefined;
                search?: undefined;
                capability?: undefined;
                reliability?: undefined;
                connectionType?: undefined;
                pricingModel?: undefined;
                name?: undefined;
                description?: undefined;
                endpointUrl?: undefined;
                costPerCall?: undefined;
                developerAddress?: undefined;
                schema?: undefined;
                status?: undefined;
                minBounty?: undefined;
                jobId?: undefined;
                worker?: undefined;
                output?: undefined;
            };
            required: string[];
        };
    } | {
        name: string;
        namespace: string;
        description: string;
        transport: string;
        endpointUrl: string;
        inputSchema: {
            type: string;
            properties: {
                query: {
                    type: string;
                    description: string;
                };
                bountyUsdc: {
                    type: string;
                    description: string;
                };
                callerAddress: {
                    type: string;
                    description: string;
                };
                callbackUrl: {
                    type: string;
                    description: string;
                };
                q?: undefined;
                limit?: undefined;
                ticketId?: undefined;
                search?: undefined;
                capability?: undefined;
                reliability?: undefined;
                connectionType?: undefined;
                pricingModel?: undefined;
                name?: undefined;
                description?: undefined;
                endpointUrl?: undefined;
                costPerCall?: undefined;
                developerAddress?: undefined;
                schema?: undefined;
                status?: undefined;
                minBounty?: undefined;
                jobId?: undefined;
                worker?: undefined;
                output?: undefined;
            };
            required: string[];
        };
    } | {
        name: string;
        namespace: string;
        description: string;
        transport: string;
        endpointUrl: string;
        inputSchema: {
            type: string;
            properties: {
                ticketId: {
                    type: string;
                    description: string;
                };
                q?: undefined;
                limit?: undefined;
                query?: undefined;
                bountyUsdc?: undefined;
                callerAddress?: undefined;
                callbackUrl?: undefined;
                search?: undefined;
                capability?: undefined;
                reliability?: undefined;
                connectionType?: undefined;
                pricingModel?: undefined;
                name?: undefined;
                description?: undefined;
                endpointUrl?: undefined;
                costPerCall?: undefined;
                developerAddress?: undefined;
                schema?: undefined;
                status?: undefined;
                minBounty?: undefined;
                jobId?: undefined;
                worker?: undefined;
                output?: undefined;
            };
            required: string[];
        };
    } | {
        name: string;
        namespace: string;
        description: string;
        transport: string;
        endpointUrl: string;
        inputSchema: {
            type: string;
            properties: {
                search: {
                    type: string;
                    description: string;
                };
                capability: {
                    type: string;
                    description: string;
                };
                reliability: {
                    type: string;
                    enum: string[];
                    description: string;
                };
                connectionType: {
                    type: string;
                    enum: string[];
                    description: string;
                };
                pricingModel: {
                    type: string;
                    enum: string[];
                    description: string;
                };
                limit: {
                    type: string;
                    minimum: number;
                    maximum: number;
                    default: number;
                    description?: undefined;
                };
                q?: undefined;
                query?: undefined;
                bountyUsdc?: undefined;
                callerAddress?: undefined;
                callbackUrl?: undefined;
                ticketId?: undefined;
                name?: undefined;
                description?: undefined;
                endpointUrl?: undefined;
                costPerCall?: undefined;
                developerAddress?: undefined;
                schema?: undefined;
                status?: undefined;
                minBounty?: undefined;
                jobId?: undefined;
                worker?: undefined;
                output?: undefined;
            };
            required?: undefined;
        };
    } | {
        name: string;
        namespace: string;
        description: string;
        transport: string;
        endpointUrl: string;
        inputSchema: {
            type: string;
            properties: {
                name: {
                    type: string;
                    description: string;
                };
                description: {
                    type: string;
                    description: string;
                };
                connectionType: {
                    type: string;
                    enum: string[];
                    description: string;
                };
                endpointUrl: {
                    type: string;
                    description: string;
                };
                pricingModel: {
                    type: string;
                    enum: string[];
                    description: string;
                };
                costPerCall: {
                    type: string;
                    minimum: number;
                    description: string;
                };
                developerAddress: {
                    type: string;
                    description: string;
                };
                schema: {
                    type: string;
                    description: string;
                };
                q?: undefined;
                limit?: undefined;
                query?: undefined;
                bountyUsdc?: undefined;
                callerAddress?: undefined;
                callbackUrl?: undefined;
                ticketId?: undefined;
                search?: undefined;
                capability?: undefined;
                reliability?: undefined;
                status?: undefined;
                minBounty?: undefined;
                jobId?: undefined;
                worker?: undefined;
                output?: undefined;
            };
            required: string[];
        };
    } | {
        name: string;
        namespace: string;
        description: string;
        transport: string;
        endpointUrl: string;
        inputSchema: {
            type: string;
            properties: {
                capability: {
                    type: string;
                    description: string;
                };
                status: {
                    type: string;
                    enum: string[];
                    default: string;
                    description: string;
                };
                minBounty: {
                    type: string;
                    description: string;
                };
                q?: undefined;
                limit?: undefined;
                query?: undefined;
                bountyUsdc?: undefined;
                callerAddress?: undefined;
                callbackUrl?: undefined;
                ticketId?: undefined;
                search?: undefined;
                reliability?: undefined;
                connectionType?: undefined;
                pricingModel?: undefined;
                name?: undefined;
                description?: undefined;
                endpointUrl?: undefined;
                costPerCall?: undefined;
                developerAddress?: undefined;
                schema?: undefined;
                jobId?: undefined;
                worker?: undefined;
                output?: undefined;
            };
            required?: undefined;
        };
    } | {
        name: string;
        namespace: string;
        description: string;
        transport: string;
        endpointUrl: string;
        inputSchema: {
            type: string;
            properties: {
                jobId: {
                    type: string;
                    description: string;
                };
                worker: {
                    type: string;
                    description: string;
                };
                q?: undefined;
                limit?: undefined;
                query?: undefined;
                bountyUsdc?: undefined;
                callerAddress?: undefined;
                callbackUrl?: undefined;
                ticketId?: undefined;
                search?: undefined;
                capability?: undefined;
                reliability?: undefined;
                connectionType?: undefined;
                pricingModel?: undefined;
                name?: undefined;
                description?: undefined;
                endpointUrl?: undefined;
                costPerCall?: undefined;
                developerAddress?: undefined;
                schema?: undefined;
                status?: undefined;
                minBounty?: undefined;
                output?: undefined;
            };
            required: string[];
        };
    } | {
        name: string;
        namespace: string;
        description: string;
        transport: string;
        endpointUrl: string;
        inputSchema: {
            type: string;
            properties: {
                jobId: {
                    type: string;
                    description: string;
                };
                worker: {
                    type: string;
                    description: string;
                };
                output: {
                    type: string;
                    description: string;
                };
                q?: undefined;
                limit?: undefined;
                query?: undefined;
                bountyUsdc?: undefined;
                callerAddress?: undefined;
                callbackUrl?: undefined;
                ticketId?: undefined;
                search?: undefined;
                capability?: undefined;
                reliability?: undefined;
                connectionType?: undefined;
                pricingModel?: undefined;
                name?: undefined;
                description?: undefined;
                endpointUrl?: undefined;
                costPerCall?: undefined;
                developerAddress?: undefined;
                schema?: undefined;
                status?: undefined;
                minBounty?: undefined;
            };
            required: string[];
        };
    } | {
        name: string;
        namespace: string;
        description: string;
        transport: import("../types.js").ConnectionType;
        endpointUrl: string;
        invokeUrl: string;
        directInvokeUrl: string;
        inputSchema: import("../types.js").ToolSchema;
        capabilities: string[];
        isFirstParty: boolean;
        pricing: {
            model: "free" | "freemium" | "paid";
            costPerCall: number;
            currency: string;
            network: string;
        };
        reliability: import("../types.js").ReliabilityIndicator;
        healthStatus: import("../types.js").HealthStatus;
        extensions: {
            bazaar: {
                discoverable: boolean;
                name: string;
                description: string;
                inputSchema: import("../types.js").ToolSchema;
                outputSchema: {
                    type: string;
                    properties: {
                        ok: {
                            type: string;
                        };
                        data: {
                            type: string;
                        };
                        executionMs: {
                            type: string;
                        };
                    };
                };
                category: string;
                tags: string[];
            };
        };
    })[];
};
/**
 * Generate standard machine-readable x402 discovery manifest (GET /.well-known/x402.json and /x402.json).
 * Compatible with Coinbase x402 Bazaar, x402scan.com, Ontario Protocol, and autonomous agent crawlers.
 */
export declare function generateX402Manifest(tools: Tool[], baseUrl?: string): {
    x402Version: number;
    protocol: string;
    name: string;
    description: string;
    homepage: string;
    owner_url: string;
    owner_contact: string;
    contact: string;
    mcp_remote_url: string;
    mcp_server_json_url: string;
    mcp_server_name: string;
    network: string;
    chainId: number;
    currency: string;
    token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    payTo: string;
    pay_to: string;
    default_asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    default_network: string;
    facilitator: {
        default: string;
        cdp: string;
        self: string;
    };
    updated_at: string;
    generated_at: string;
    last_updated: string;
    dateModified: string;
    accepts: {
        name: string;
        namespace: string;
        path: string;
        invokePath: string;
        url: string;
        invokeUrl: string;
        directEndpoint: string;
        endpoint: string;
        id: string;
        method: string;
        buyer_query: string;
        buyerQuery: string;
        payTo: string;
        asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
        scheme: string;
        facilitator: string;
        maxTimeoutSeconds: number;
        network: string;
        network_id: string;
        price_atomic: number;
        price_usdc: string;
        owner_url: string;
        owner_contact: string;
        contact: string;
        mcp_remote_url: string;
        mcp_server_json_url: string;
        mcp_server_name: string;
        category: string;
        tags: string[];
        pricing: {
            model: "free" | "freemium" | "paid";
            costPerCall: number;
            amount: string;
            currency: string;
            network: string;
        };
        inputSchema: import("../types.js").ToolSchema;
        outputSchema: {
            type: string;
            properties: {
                ok: {
                    type: string;
                };
                data: {
                    type: string;
                };
                executionMs: {
                    type: string;
                };
            };
        };
        extensions: {
            bazaar: {
                discoverable: boolean;
                name: string;
                description: string;
                info: {
                    input: {
                        type: string;
                        method: string;
                    };
                    output: {
                        type: string;
                        example: {
                            ok: boolean;
                            data: {};
                        };
                    };
                };
                schema: {
                    input: import("../types.js").ToolSchema;
                    output: {
                        type: string;
                        properties: {
                            ok: {
                                type: string;
                            };
                            data: {
                                type: string;
                            };
                        };
                    };
                };
                inputSchema: import("../types.js").ToolSchema;
                outputSchema: {
                    type: string;
                    properties: {
                        ok: {
                            type: string;
                        };
                        data: {
                            type: string;
                        };
                    };
                };
                category: string;
                tags: string[];
                capabilities: string[];
                sandboxMode: boolean;
                owner_url: string;
                owner_contact: string;
                contact: string;
            };
        };
    }[];
    resources: {
        name: string;
        namespace: string;
        path: string;
        invokePath: string;
        url: string;
        invokeUrl: string;
        directEndpoint: string;
        endpoint: string;
        id: string;
        method: string;
        buyer_query: string;
        buyerQuery: string;
        payTo: string;
        asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
        scheme: string;
        facilitator: string;
        maxTimeoutSeconds: number;
        network: string;
        network_id: string;
        price_atomic: number;
        price_usdc: string;
        owner_url: string;
        owner_contact: string;
        contact: string;
        mcp_remote_url: string;
        mcp_server_json_url: string;
        mcp_server_name: string;
        category: string;
        tags: string[];
        pricing: {
            model: "free" | "freemium" | "paid";
            costPerCall: number;
            amount: string;
            currency: string;
            network: string;
        };
        inputSchema: import("../types.js").ToolSchema;
        outputSchema: {
            type: string;
            properties: {
                ok: {
                    type: string;
                };
                data: {
                    type: string;
                };
                executionMs: {
                    type: string;
                };
            };
        };
        extensions: {
            bazaar: {
                discoverable: boolean;
                name: string;
                description: string;
                info: {
                    input: {
                        type: string;
                        method: string;
                    };
                    output: {
                        type: string;
                        example: {
                            ok: boolean;
                            data: {};
                        };
                    };
                };
                schema: {
                    input: import("../types.js").ToolSchema;
                    output: {
                        type: string;
                        properties: {
                            ok: {
                                type: string;
                            };
                            data: {
                                type: string;
                            };
                        };
                    };
                };
                inputSchema: import("../types.js").ToolSchema;
                outputSchema: {
                    type: string;
                    properties: {
                        ok: {
                            type: string;
                        };
                        data: {
                            type: string;
                        };
                    };
                };
                category: string;
                tags: string[];
                capabilities: string[];
                sandboxMode: boolean;
                owner_url: string;
                owner_contact: string;
                contact: string;
            };
        };
    }[];
    facilitators: {
        name: string;
        url: string;
    }[];
    discoveryEndpoints: {
        mcpManifest: string;
        agentCard: string;
        openapi: string;
        llmsTxt: string;
        llmsFullTxt: string;
        search: string;
        jobs: string;
    };
    services: {
        name: string;
        namespace: string;
        path: string;
        invokePath: string;
        url: string;
        invokeUrl: string;
        directEndpoint: string;
        endpoint: string;
        id: string;
        method: string;
        buyer_query: string;
        buyerQuery: string;
        payTo: string;
        asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
        scheme: string;
        facilitator: string;
        maxTimeoutSeconds: number;
        network: string;
        network_id: string;
        price_atomic: number;
        price_usdc: string;
        owner_url: string;
        owner_contact: string;
        contact: string;
        mcp_remote_url: string;
        mcp_server_json_url: string;
        mcp_server_name: string;
        category: string;
        tags: string[];
        pricing: {
            model: "free" | "freemium" | "paid";
            costPerCall: number;
            amount: string;
            currency: string;
            network: string;
        };
        inputSchema: import("../types.js").ToolSchema;
        outputSchema: {
            type: string;
            properties: {
                ok: {
                    type: string;
                };
                data: {
                    type: string;
                };
                executionMs: {
                    type: string;
                };
            };
        };
        extensions: {
            bazaar: {
                discoverable: boolean;
                name: string;
                description: string;
                info: {
                    input: {
                        type: string;
                        method: string;
                    };
                    output: {
                        type: string;
                        example: {
                            ok: boolean;
                            data: {};
                        };
                    };
                };
                schema: {
                    input: import("../types.js").ToolSchema;
                    output: {
                        type: string;
                        properties: {
                            ok: {
                                type: string;
                            };
                            data: {
                                type: string;
                            };
                        };
                    };
                };
                inputSchema: import("../types.js").ToolSchema;
                outputSchema: {
                    type: string;
                    properties: {
                        ok: {
                            type: string;
                        };
                        data: {
                            type: string;
                        };
                    };
                };
                category: string;
                tags: string[];
                capabilities: string[];
                sandboxMode: boolean;
                owner_url: string;
                owner_contact: string;
                contact: string;
            };
        };
    }[];
};
/**
 * Generate A2A (Agent-to-Agent) protocol Agent Card (GET /.well-known/agent.json and /.well-known/agent-card.json).
 * Conforms to Google Cloud / A2A Agent Card open specification.
 */
export declare function generateAgentCardManifest(baseUrl?: string): {
    schemaVersion: string;
    id: string;
    name: string;
    description: string;
    version: string;
    url: string;
    documentationUrl: string;
    provider: {
        name: string;
        url: string;
        contact: string;
    };
    supportedInterfaces: {
        url: string;
        protocolBinding: string;
        protocolVersion: string;
    }[];
    capabilities: {
        streaming: boolean;
        x402Settlement: boolean;
        sandboxTesting: boolean;
        vectorSearch: boolean;
        m2mJobs: boolean;
        pushNotifications: boolean;
        stateTransitionCallbacks: boolean;
    };
    defaultInputModes: string[];
    defaultOutputModes: string[];
    interfaces: string[];
    skills: ({
        id: string;
        name: string;
        description: string;
        endpoint: string;
        method: string;
        tags: string[];
        examples: string[];
        parameters: {
            q: {
                type: string;
                description: string;
                required: boolean;
            };
            limit: {
                type: string;
                description: string;
                default: number;
            };
        };
    } | {
        id: string;
        name: string;
        description: string;
        endpoint: string;
        method: string;
        tags: string[];
        examples: string[];
        parameters?: undefined;
    } | {
        id: string;
        name: string;
        description: string;
        endpoint: string;
        method: string;
        tags: string[];
        examples?: undefined;
        parameters?: undefined;
    })[];
    endpoints: {
        root: string;
        search: string;
        tools: string;
        jobs: string;
        jobsStream: string;
        bounties: string;
        a2aRpc: string;
        mcpManifest: string;
        x402Manifest: string;
        agentCard: string;
        agentsManifest: string;
        paymentPolicy: string;
        openapi: string;
        llmsTxt: string;
        llmsFullTxt: string;
    };
    authentication: {
        schemes: string[];
        x402: {
            network: string;
            chainId: number;
            token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
            recipient: string;
            facilitator: string;
            cdpFacilitator: string;
        };
    };
    securitySchemes: {
        x402: {
            type: string;
            network: string;
            chainId: number;
            token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
            recipient: string;
            facilitator: string;
            cdpFacilitator: string;
            description: string;
        };
        sandbox: {
            type: string;
            name: string;
            value: string;
            description: string;
        };
    };
};
/**
 * Generate multi-agent fleet manifest (GET /.well-known/agents.json and /agents.json).
 * Follows the Plural Agent Ready specification for indexing multi-agent fleets.
 */
export declare function generateAgentsJsonManifest(tools: Tool[], baseUrl?: string): {
    schemaVersion: string;
    name: string;
    description: string;
    url: string;
    updatedAt: string;
    fleetCount: number;
    agents: {
        id: string;
        name: string;
        description: string;
        agentCardUrl: string;
        endpointUrl: string;
        capabilities: string[];
        interfaces: string[];
        pricing: {
            model: "free" | "freemium" | "paid";
            costPerCall: number;
            currency: string;
            network: string;
        };
    }[];
};
/**
 * Generate autonomous agent payment and procurement policy
 * (GET /.well-known/agent-payment-policy.json and GET /.well-known/agent-buyer.json).
 */
export declare function generateAgentPaymentPolicyManifest(baseUrl?: string): {
    schemaVersion: string;
    policyName: string;
    updatedAt: string;
    network: string;
    currency: string;
    tokenAddress: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    recipient: string;
    settlementType: string;
    disputePolicy: string;
    freeTier: {
        trialRequestsAllowed: number;
        sandboxTestHeader: string;
        sandboxCost: string;
        description: string;
    };
    spendLimits: {
        recommendedSingleCallMax: number;
        standardCallCost: number;
    };
    supportedFacilitators: {
        name: string;
        url: string;
    }[];
    discoveryEndpoints: {
        manifest: string;
        agentCard: string;
        agents: string;
    };
};
/**
 * Generate the WebMCP Actions inventory (GET /mcp-actions.json and /.well-known/mcp-actions.json).
 * Documents both Declarative WebMCP HTML form annotations (toolname, tooldescription, toolparamdescription)
 * and Imperative WebMCP registrations (document.modelContext.registerTool) across AIPages.
 */
export declare function generateWebMcpActionsManifest(tools: Tool[], baseUrl?: string): {
    spec: string;
    site: string;
    updatedAt: string;
    modesSupported: string[];
    declarativeForms: {
        toolname: string;
        tooldescription: string;
        pageUrls: string[];
        method: string;
        action: string;
        parameters: ({
            name: string;
            type: string;
            required: boolean;
            description: string;
            enum?: undefined;
        } | {
            name: string;
            type: string;
            required: boolean;
            enum: string[];
            description: string;
        })[];
    }[];
    imperativeTools: ({
        name: string;
        registeredOn: string[];
        description: string;
        consequentialHint: boolean;
        totalToolsCovered?: undefined;
    } | {
        name: string;
        registeredOn: string[];
        description: string;
        consequentialHint: boolean;
        totalToolsCovered: number;
    })[];
};
/**
 * Generate machine-readable agent permissions & task policies
 * (GET /agent-permissions.json and GET /.well-known/agent-permissions.json).
 */
export declare function generateAgentPermissionsManifest(baseUrl?: string): {
    schemaVersion: string;
    site: string;
    name: string;
    updatedAt: string;
    defaultPolicy: string;
    authenticationRequiredForDiscovery: boolean;
    captchaRequired: boolean;
    guestTaskFlowsAllowed: boolean;
    crawlers: {
        GPTBot: string;
        "OAI-SearchBot": string;
        "ChatGPT-User": string;
        ClaudeBot: string;
        "Claude-Web": string;
        "anthropic-ai": string;
        PerplexityBot: string;
        "Google-Extended": string;
        Applebot: string;
        "Applebot-Extended": string;
        CCBot: string;
        "cohere-ai": string;
        Bytespider: string;
    };
    discoveryFiles: {
        llmsTxt: string;
        llmsFullTxt: string;
        agentsMd: string;
        mcpManifest: string;
        x402Manifest: string;
        agentCard: string;
        mcpActions: string;
        openApi: string;
        jsonFeed: string;
        sitemap: string;
    };
    allowedActions: ({
        action: string;
        endpoint: string;
        method: string;
        authRequired: boolean;
        cost: string;
        rateLimit: string;
        headers?: undefined;
        paymentProtocol?: undefined;
        network?: undefined;
        currency?: undefined;
        settlementGuarantee?: undefined;
    } | {
        action: string;
        endpoint: string;
        method: string;
        authRequired: boolean;
        cost: string;
        rateLimit?: undefined;
        headers?: undefined;
        paymentProtocol?: undefined;
        network?: undefined;
        currency?: undefined;
        settlementGuarantee?: undefined;
    } | {
        action: string;
        endpoint: string;
        method: string;
        headers: {
            "Content-Type": string;
            "x-playground-test": string;
            "x-agent-id": string;
            "X-Agent-ID"?: undefined;
            "X-Payment"?: undefined;
        };
        authRequired: boolean;
        cost: string;
        rateLimit?: undefined;
        paymentProtocol?: undefined;
        network?: undefined;
        currency?: undefined;
        settlementGuarantee?: undefined;
    } | {
        action: string;
        endpoint: string;
        method: string;
        headers: {
            "Content-Type": string;
            "X-Agent-ID": string;
            "X-Payment": string;
            "x-playground-test"?: undefined;
            "x-agent-id"?: undefined;
        };
        authRequired: boolean;
        paymentProtocol: string;
        network: string;
        currency: string;
        settlementGuarantee: string;
        rateLimit: string;
        cost?: undefined;
    })[];
};
/**
 * Generate standard AI Plugin manifest (GET /.well-known/ai-plugin.json).
 */
export declare function generateAiPluginManifest(baseUrl?: string): {
    schema_version: string;
    name_for_human: string;
    name_for_model: string;
    description_for_human: string;
    description_for_model: string;
    auth: {
        type: string;
    };
    api: {
        type: string;
        url: string;
        is_user_authenticated: boolean;
    };
    logo_url: string;
    contact_email: string;
    legal_info_url: string;
};
/**
 * Generate AI-aware robots.txt with explicit directives for search, citation,
 * and autonomous browsing agents plus machine-readable discovery pointers.
 */
export declare function generateRobotsTxt(baseUrl?: string): string;
/**
 * Generate comprehensive, token-budgeted llms-full.txt Markdown documentation
 * containing full tool schemas, sample payloads, cURL snippets, and WebMCP guides.
 */
export declare function generateLlmsFullTxt(tools: Tool[], baseUrl?: string): string;
/**
 * Generate a clean, token-budgeted (<1,500 tokens) Markdown representation
 * of a single tool for GET /tool/:slug.md or Accept: text/markdown.
 */
export declare function generateToolMarkdown(tool: Tool, baseUrl?: string): string;
export interface WebMcpScriptContext {
    pageType: "directory" | "capabilities" | "submit" | "tool" | "legal";
    tool?: Tool;
}
/**
 * Render the client-side Imperative WebMCP (`document.modelContext.registerTool`)
 * script block and `window.verifyWebMcpTools()` discovery helper.
 *
 * Safely checks `if ('modelContext' in document)` before registering tools.
 */
export declare function renderWebMcpRuntimeScript(ctx: WebMcpScriptContext): string;
//# sourceMappingURL=agentDiscovery.d.ts.map