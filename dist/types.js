/**
 * Core data model for the `tools` collection in MongoDB Atlas.
 */
/**
 * Derive endpoint health and compact reliability indicator from stored tool results.
 * Returns explicit "unchecked" enum state when no result exists.
 */
export function deriveReliability(tool) {
    const lastCheckedDate = tool.lastChecked ?? tool.lastCheckedAt;
    const parsedChecked = lastCheckedDate ? new Date(lastCheckedDate) : null;
    const checkedMs = parsedChecked ? parsedChecked.getTime() : Number.NaN;
    const healthStatus = tool.healthStatus ?? "unknown";
    const failureReason = tool.failureReason ?? null;
    // Unchecked / no valid stored result exists
    if (!parsedChecked || Number.isNaN(checkedMs) || healthStatus === "unknown") {
        return {
            healthStatus,
            lastCheckedIso: null,
            failureReason: null,
            reliability: "unchecked",
        };
    }
    const lastCheckedIso = parsedChecked.toISOString();
    // Failing endpoint
    if (healthStatus === "inactive") {
        return {
            healthStatus: "inactive",
            lastCheckedIso,
            failureReason,
            reliability: "failing",
        };
    }
    // Active endpoint: evaluate freshness
    const ageMs = Date.now() - checkedMs;
    const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
    if (ageMs > TWENTY_FOUR_HOURS_MS) {
        return {
            healthStatus: "active",
            lastCheckedIso,
            failureReason: null,
            reliability: "degraded",
        };
    }
    return {
        healthStatus: "active",
        lastCheckedIso,
        failureReason: null,
        reliability: "high",
    };
}
/**
 * Projection of a Tool document suitable for API responses (no embedding).
 */
export function toSearchResult(tool, score) {
    const { reliability } = deriveReliability(tool);
    return {
        namespace: tool.namespace,
        name: tool.name,
        description: tool.description,
        connectionType: tool.connectionType,
        endpointUrl: tool.endpointUrl,
        healthStatus: tool.healthStatus,
        lastChecked: tool.lastChecked ?? tool.lastCheckedAt,
        failureReason: tool.failureReason ?? null,
        reliability,
        score: Number(score.toFixed(4)),
    };
}
//# sourceMappingURL=types.js.map