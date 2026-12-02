/**
 * Live EVM Smart Contract Risk Auditor & Bytecode Scanner (Base Mainnet)
 *
 * Fetches real deployed bytecode and EIP-1967 proxy slots via Base Mainnet RPC,
 * scans EVM opcodes (correctly skipping PUSH1-PUSH32 immediate operands) and
 * function selectors, and enriches with live GoPlus Base token security telemetry.
 */
import { createPublicClient, fallback, http, isAddress, getAddress } from "viem";
import { base } from "viem/chains";
// EIP-1967 implementation storage slot: bytes32(uint256(keccak256('eip1967.proxy.implementation')) - 1)
const EIP1967_IMPL_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const MINT_SELECTORS = ["40c10f19", "a0712d68"]; // mint(address,uint256), mint(uint256)
const BLACKLIST_SELECTORS = ["f9f92be4", "44337ea1", "fe575a87"]; // blacklist / addBlackList / isBlacklisted
function getBaseRpcClient() {
    const urls = [
        process.env.BASE_RPC_URL?.trim(),
        "https://mainnet.base.org",
        "https://base.llamarpc.com",
        "https://base-rpc.publicnode.com",
        "https://1rpc.io/base",
    ].filter((u) => Boolean(u));
    return createPublicClient({
        chain: base,
        transport: fallback(urls.map((u) => http(u, { timeout: 6_000 }))),
    });
}
function scanEvmOpcodes(bytecodeHex) {
    const hex = bytecodeHex.startsWith("0x") ? bytecodeHex.slice(2).toLowerCase() : bytecodeHex.toLowerCase();
    let hasDelegateCall = false;
    let hasSelfDestruct = false;
    for (let i = 0; i + 1 < hex.length; i += 2) {
        const opcode = Number.parseInt(hex.slice(i, i + 2), 16);
        if (opcode === 0xf4)
            hasDelegateCall = true;
        else if (opcode === 0xff)
            hasSelfDestruct = true;
        // PUSH1 (0x60) .. PUSH32 (0x7f): skip N immediate operand bytes
        if (opcode >= 0x60 && opcode <= 0x7f) {
            const pushBytes = opcode - 0x5f;
            i += pushBytes * 2;
        }
    }
    const hasMintSelector = MINT_SELECTORS.some((sel) => hex.includes(sel));
    const hasBlacklistSelector = BLACKLIST_SELECTORS.some((sel) => hex.includes(sel));
    return { hasDelegateCall, hasSelfDestruct, hasMintSelector, hasBlacklistSelector };
}
async function fetchGoPlusBaseSecurity(address) {
    try {
        const url = `https://api.gopluslabs.io/api/v1/token_security/8453?contract_addresses=${address.toLowerCase()}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(4_500) });
        if (!res.ok)
            return null;
        const body = (await res.json());
        return body?.result?.[address.toLowerCase()] ?? null;
    }
    catch {
        return null;
    }
}
export async function auditContractRisk(req) {
    const rawAddress = (req?.contractAddress || "").trim();
    const chainId = req?.chainId ?? 8453;
    const auditedAt = new Date().toISOString();
    if (!isAddress(rawAddress)) {
        return {
            success: false,
            statusCode: 400,
            contractAddress: rawAddress,
            chainId,
            isContract: false,
            bytecodeSize: 0,
            blockNumber: 0,
            dataSource: "validation",
            riskScore: 0,
            riskLevel: "low",
            isHoneypot: false,
            canMint: false,
            canBlacklist: false,
            isProxy: false,
            hasSelfDestruct: false,
            vulnerabilities: [],
            summary: `Invalid EVM address '${rawAddress}'. Expected 0x-prefixed 40-hex address.`,
            auditedAt,
            error: `Invalid EVM address '${rawAddress}'.`,
        };
    }
    const address = getAddress(rawAddress);
    try {
        const client = getBaseRpcClient();
        const [blockNumberBig, code] = await Promise.all([
            client.getBlockNumber(),
            client.getCode({ address }),
        ]);
        const blockNumber = Number(blockNumberBig);
        const bytecode = code && code !== "0x" ? code : "0x";
        const bytecodeSize = bytecode.length > 2 ? (bytecode.length - 2) / 2 : 0;
        if (bytecodeSize === 0) {
            return {
                success: true,
                contractAddress: address,
                chainId,
                isContract: false,
                bytecodeSize: 0,
                blockNumber,
                implementationAddress: null,
                dataSource: "base_mainnet_rpc",
                riskScore: 0,
                riskLevel: "low",
                isHoneypot: false,
                canMint: false,
                canBlacklist: false,
                isProxy: false,
                hasSelfDestruct: false,
                vulnerabilities: [
                    {
                        id: "RUG-01",
                        name: "Hidden Mint Privileges",
                        severity: "high",
                        description: "No contract bytecode at address.",
                        detected: false,
                    },
                    {
                        id: "RUG-02",
                        name: "Transfer Blacklist / Anti-Whale Trap",
                        severity: "critical",
                        description: "No contract bytecode at address.",
                        detected: false,
                    },
                    {
                        id: "RUG-03",
                        name: "Upgradeable Proxy Implementation",
                        severity: "medium",
                        description: "No contract bytecode at address.",
                        detected: false,
                    },
                    {
                        id: "RUG-04",
                        name: "Self-Destruct Opcode Detected",
                        severity: "critical",
                        description: "No contract bytecode at address.",
                        detected: false,
                    },
                ],
                summary: `Address ${address} on chain ${chainId} has no deployed contract bytecode (EOA or empty address) at block ${blockNumber}.`,
                auditedAt,
            };
        }
        const [implSlotRaw, goplus] = await Promise.all([
            client.getStorageAt({ address, slot: EIP1967_IMPL_SLOT }).catch(() => "0x"),
            req?.checkBytecodeOnly ? Promise.resolve(null) : fetchGoPlusBaseSecurity(address),
        ]);
        const implClean = implSlotRaw && /^0x0{24}[a-fA-F0-9]{40}$/.test(implSlotRaw) && !/^0x0+$/.test(implSlotRaw)
            ? getAddress(`0x${implSlotRaw.slice(-40)}`)
            : null;
        const opcodes = scanEvmOpcodes(bytecode);
        const isProxy = Boolean(implClean) || opcodes.hasDelegateCall || goplus?.is_proxy === "1";
        const canMint = opcodes.hasMintSelector || goplus?.is_mintable === "1";
        const canBlacklist = opcodes.hasBlacklistSelector || goplus?.is_blacklisted === "1";
        const hasSelfDestruct = opcodes.hasSelfDestruct || goplus?.selfdestruct === "1";
        const isHoneypot = goplus?.is_honeypot === "1";
        let riskScore = 0;
        if (isHoneypot)
            riskScore += 55;
        if (hasSelfDestruct)
            riskScore += 30;
        if (canBlacklist)
            riskScore += 20;
        if (canMint)
            riskScore += 15;
        if (isProxy)
            riskScore += 15;
        riskScore = Math.min(100, riskScore);
        let riskLevel = "low";
        if (riskScore >= 70 || isHoneypot)
            riskLevel = "critical";
        else if (riskScore >= 45)
            riskLevel = "high";
        else if (riskScore >= 20)
            riskLevel = "medium";
        const vulnerabilities = [
            {
                id: "RUG-01",
                name: "Mint Function Selector / Mintable Flag",
                severity: "high",
                description: "Bytecode contains ERC-20 mint selectors or GoPlus reports mintable supply.",
                detected: canMint,
            },
            {
                id: "RUG-02",
                name: "Blacklist / Honeypot Restriction",
                severity: "critical",
                description: "Bytecode contains blacklist selectors or GoPlus flags honeypot transfer traps.",
                detected: canBlacklist || isHoneypot,
            },
            {
                id: "RUG-03",
                name: "Upgradeable Proxy (EIP-1967 / DELEGATECALL)",
                severity: "medium",
                description: implClean
                    ? `EIP-1967 proxy pointing to implementation ${implClean}.`
                    : "Contract bytecode uses DELEGATECALL or proxy routing.",
                detected: isProxy,
            },
            {
                id: "RUG-04",
                name: "Self-Destruct Opcode Detected",
                severity: "critical",
                description: "Bytecode contains SELFDESTRUCT (0xff) opcode outside PUSH operands.",
                detected: hasSelfDestruct,
            },
        ];
        const dataSource = goplus ? "base_mainnet_rpc+goplus" : "base_mainnet_rpc";
        return {
            success: true,
            contractAddress: address,
            chainId,
            isContract: true,
            bytecodeSize,
            blockNumber,
            implementationAddress: implClean,
            tokenName: goplus?.token_name ?? null,
            tokenSymbol: goplus?.token_symbol ?? null,
            dataSource,
            riskScore,
            riskLevel,
            isHoneypot,
            canMint,
            canBlacklist,
            isProxy,
            hasSelfDestruct,
            vulnerabilities,
            summary: `Contract ${address} on chain ${chainId} (${bytecodeSize} bytes at block ${blockNumber}) scored ${riskScore}/100 (${riskLevel} risk).`,
            auditedAt,
        };
    }
    catch (err) {
        return {
            success: false,
            statusCode: 503,
            contractAddress: address,
            chainId,
            isContract: false,
            bytecodeSize: 0,
            blockNumber: 0,
            dataSource: "base_mainnet_rpc",
            riskScore: 0,
            riskLevel: "low",
            isHoneypot: false,
            canMint: false,
            canBlacklist: false,
            isProxy: false,
            hasSelfDestruct: false,
            vulnerabilities: [],
            summary: "",
            auditedAt,
            error: `Base RPC audit failed: ${err instanceof Error ? err.message : String(err)}`,
        };
    }
}
//# sourceMappingURL=rugcheck.js.map