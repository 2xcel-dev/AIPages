/**
 * Uptime Watchdog — pings every active tool endpoint every 30 min.
 * Persistent 502/offline → MongoDB status: active → degraded → inactive.
 */
import { MongoClient } from "mongodb";
export declare function runWatchdog(injectedClient?: MongoClient): Promise<void>;
//# sourceMappingURL=watchdog.d.ts.map