/**
 * AUS Claude Reason Service
 *
 * Deep analytical reasoning, chain-of-thought verification, and multi-step inference
 * backed by the live Anthropic Messages API. Fails loudly (503) if ANTHROPIC_API_KEY
 * is not configured — never returns synthetic placeholder reasoning.
 */
export async function executeClaudeReason(req) {
    const prompt = typeof req?.prompt === "string" ? req.prompt.trim() : "";
    const system_instruction = typeof req?.system_instruction === "string" ? req.system_instruction.trim() : undefined;
    const max_tokens = Math.min(Math.max(Number(req?.max_tokens) || 1024, 64), 4096);
    const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    if (!prompt) {
        return {
            success: false,
            statusCode: 400,
            utility: "claude-reason",
            request_id: requestId,
            result: "",
            error: "Missing 'prompt' field in payload.",
        };
    }
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
        return {
            success: false,
            statusCode: 503,
            utility: "claude-reason",
            request_id: requestId,
            result: "",
            error: "claude-reason is unavailable: ANTHROPIC_API_KEY is not configured.",
        };
    }
    const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-20250514";
    try {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-api-key": apiKey,
                "anthropic-version": "2023-06-01",
            },
            body: JSON.stringify({
                model,
                max_tokens,
                ...(system_instruction ? { system: system_instruction } : {}),
                messages: [{ role: "user", content: prompt }],
            }),
            signal: AbortSignal.timeout(30_000),
        });
        const data = (await res.json().catch(() => null));
        if (!res.ok || !data) {
            const upstreamMsg = data?.error?.message || `Anthropic API returned HTTP ${res.status}`;
            return {
                success: false,
                statusCode: 502,
                utility: "claude-reason",
                request_id: requestId,
                model,
                result: "",
                error: upstreamMsg,
            };
        }
        const blocks = Array.isArray(data.content) ? data.content : [];
        const text = blocks
            .filter((b) => b?.type === "text" && typeof b?.text === "string")
            .map((b) => b.text)
            .join("\n")
            .trim();
        if (!text) {
            return {
                success: false,
                statusCode: 502,
                utility: "claude-reason",
                request_id: requestId,
                model,
                result: "",
                error: "Anthropic API returned empty content.",
            };
        }
        return {
            success: true,
            utility: "claude-reason",
            request_id: requestId,
            model: typeof data.model === "string" ? data.model : model,
            result: text,
            usage: {
                input_tokens: Number(data.usage?.input_tokens ?? 0),
                output_tokens: Number(data.usage?.output_tokens ?? 0),
            },
        };
    }
    catch (err) {
        return {
            success: false,
            statusCode: 502,
            utility: "claude-reason",
            request_id: requestId,
            model,
            result: "",
            error: err instanceof Error ? err.message : String(err),
        };
    }
}
//# sourceMappingURL=claudeReason.js.map