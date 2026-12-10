/**
 * Uptime Watchdog — pings every active tool endpoint every 30 min.
 * Persistent 502/offline → MongoDB status: active → degraded → inactive.
 */
import { MongoClient } from "mongodb";
import { config } from "./config.js";
export async function runWatchdog(injectedClient) {
    const uri = config.MONGODB_URI ?? "mongodb://localhost:27017/aipages";
    const client = injectedClient ?? new MongoClient(uri);
    await client.connect();
    try {
        const db = client.db();
        const tools = db.collection("tools");
        const active = await tools.find({ status: "active" }).toArray();
        for (const t of active) {
            const targetUrl = (typeof t.endpointUrl === "string" && t.endpointUrl.trim()) ||
                (typeof t.manifestUrl === "string" && t.manifestUrl.trim()) ||
                (typeof t.endpoint === "string" && t.endpoint.trim()) ||
                "";
            if (!targetUrl)
                continue;
            try {
                const r = await fetch(targetUrl, { signal: AbortSignal.timeout(8000) });
                if (r.status >= 502) {
                    await tools.updateOne({ _id: t._id }, { $set: { status: "degraded", lastWatch: new Date() } });
                }
            }
            catch {
                await tools.updateOne({ _id: t._id }, { $set: { status: "inactive", lastWatch: new Date() } });
            }
        }
        console.log(`[watchdog] checked ${active.length} active tools`);
    }
    finally {
        await client.close();
    }
}
//# sourceMappingURL=watchdog.js.map