import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./dataDir.js";

const FREE_TIER_LIMIT = 25;
const STORAGE_FILE = path.join(DATA_DIR, "free_tier_usage.json");

export interface FreeTierResult {
  allowed: boolean;
  remaining: number;
  total: number;
  current: number;
}

class FreeTierManager {
  private counts: Map<string, number> = new Map();

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(STORAGE_FILE)) {
        const raw = JSON.parse(fs.readFileSync(STORAGE_FILE, "utf-8"));
        if (raw && typeof raw === "object" && !Array.isArray(raw)) {
          const cleanMap = new Map<string, number>();
          for (const [k, v] of Object.entries(raw)) {
            const num = Number(v);
            if (Number.isFinite(num) && num >= 0) {
              cleanMap.set(k.toLowerCase().trim(), Math.floor(num));
            }
          }
          this.counts = cleanMap;
        }
      }
    } catch (e) {
      console.warn("[free-tier] Could not load usage file:", e);
    }
  }

  private persist(): void {
    try {
      const dir = path.dirname(STORAGE_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(STORAGE_FILE, JSON.stringify(Object.fromEntries(this.counts), null, 2), "utf-8");
    } catch (e) {
      console.warn("[free-tier] Could not save usage file:", e);
    }
  }

  checkAndConsume(identifier: string): FreeTierResult {
    const cleanId = (identifier || "anonymous_agent").toLowerCase().trim();
    const current = this.counts.get(cleanId) || 0;

    if (current < FREE_TIER_LIMIT) {
      const next = current + 1;
      this.counts.set(cleanId, next);
      this.persist();
      return {
        allowed: true,
        remaining: FREE_TIER_LIMIT - next,
        total: FREE_TIER_LIMIT,
        current: next,
      };
    }

    return {
      allowed: false,
      remaining: 0,
      total: FREE_TIER_LIMIT,
      current,
    };
  }

  getUsage(identifier: string): { remaining: number; total: number; current: number } {
    const cleanId = (identifier || "anonymous_agent").toLowerCase().trim();
    const current = this.counts.get(cleanId) || 0;
    return {
      remaining: Math.max(0, FREE_TIER_LIMIT - current),
      total: FREE_TIER_LIMIT,
      current,
    };
  }
}

export const freeTierManager = new FreeTierManager();
