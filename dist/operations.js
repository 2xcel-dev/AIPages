import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CANONICAL_AUS_TOOLS } from "./data/ausTools.js";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT_DIR, ".data");
const EVENTS_FILE = path.join(DATA_DIR, "analytics_events.jsonl");
const UNMET_FILE = path.join(DATA_DIR, "unmet-searches.json");
// Canonical Notion Resource Identifiers
export const NOTION_CONFIG = {
    hubPageId: "4268b03f-0cf7-8129-9d71-e36bd56c738f",
    hubPageUrl: "https://app.notion.com/p/4268b03f0cf781299d71e36bd56c738f",
    liveRequestsDbId: "4268b03f-0cf7-8112-847e-ea2ff943df16",
    demandBoardDbId: "4268b03f-0cf7-8166-8d08-e2af51eab925",
    fleetHealthDbId: "4268b03f-0cf7-81ee-9bc2-cc1e0bc1402c",
    fleetDataSourceId: "collection://4268b03f-0cf7-8148-9b86-000bb7de6ae3",
    demandDataSourceId: "collection://4268b03f-0cf7-812c-ac31-000b9dfb904c",
    requestsDataSourceId: "collection://4268b03f-0cf7-81dd-aa89-000bea37c00b",
};
export function aggregateBackendStats() {
    let totalEvents = 0;
    let agentEvents = 0;
    let humanEvents = 0;
    const rawEvents = [];
    if (fs.existsSync(EVENTS_FILE)) {
        try {
            const lines = fs.readFileSync(EVENTS_FILE, "utf-8").split("\n").filter(Boolean);
            totalEvents = lines.length;
            for (const line of lines) {
                try {
                    const ev = JSON.parse(line);
                    if (ev.isAgent)
                        agentEvents++;
                    else
                        humanEvents++;
                    rawEvents.push(ev);
                }
                catch { }
            }
        }
        catch (e) {
            console.warn("[operations] Warning reading events:", e.message);
        }
    }
    let unmetDemandCount = 0;
    let totalBountiesUsdc = 0;
    const demandList = [];
    if (fs.existsSync(UNMET_FILE)) {
        try {
            const unmetData = JSON.parse(fs.readFileSync(UNMET_FILE, "utf-8"));
            const records = Object.values(unmetData);
            unmetDemandCount = records.length;
            for (const rec of records) {
                const bounty = Number(rec.bountyUsdc) || 0;
                totalBountiesUsdc += bounty;
                let queryStr = "Unknown Query";
                if (typeof rec.query === "string") {
                    queryStr = rec.query;
                }
                else if (rec.query && typeof rec.query === "object") {
                    queryStr = rec.query.query || rec.query.raw || rec.query.input || (rec.ticketId ? `Capability ${rec.ticketId}` : "Custom Query");
                }
                demandList.push({
                    query: queryStr,
                    count: rec.count || 1,
                    bountyUsdc: bounty,
                    ticketId: rec.ticketId || "dem_pending",
                    status: rec.status || "collecting_demand",
                });
            }
        }
        catch (e) {
            console.warn("[operations] Warning reading unmet searches:", e.message);
        }
    }
    demandList.sort((a, b) => (b.bountyUsdc - a.bountyUsdc) || (b.count - a.count));
    const recentAgentEvents = rawEvents
        .filter((e) => e.isAgent || (e.userAgent && /bot|crawler|agent|python|curl|go-http|axios/i.test(e.userAgent)))
        .slice(-10)
        .map((e) => {
        let maskedIp = "masked";
        if (e.ip) {
            if (e.ip.includes(".")) {
                maskedIp = e.ip.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)/, "$1.$2.*.*");
            }
            else if (e.ip.includes(":")) {
                maskedIp = e.ip.split(":").slice(0, 3).join(":") + ":*";
            }
        }
        return {
            path: e.path || "/",
            ip: maskedIp,
            userAgent: (e.userAgent || "Unknown Agent").slice(0, 100),
            timestamp: e.timestamp || e.receivedAt || new Date().toISOString(),
        };
    });
    return {
        timestamp: new Date().toISOString(),
        totalEvents,
        agentEvents,
        humanEvents,
        unmetDemandCount,
        totalBountiesUsdc,
        activeFleetCount: CANONICAL_AUS_TOOLS.length,
        topDemandQueries: demandList.slice(0, 10),
        recentAgentEvents,
    };
}
//# sourceMappingURL=operations.js.map