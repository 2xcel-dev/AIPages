/**
 * Sales ledger: one line for every payment we really collected. Lines are only ever added.
 *
 * Off-chain vouchers are left out, because no money moves for them.
 */
import fs from "node:fs";
import path from "node:path";
import type { Collection } from "mongodb";
import { formatUnits } from "viem";
import { DATA_DIR } from "./dataDir.js";

export interface LedgerEntry {
  /** The transaction hash, so one payment can only ever be one line. */
  _id: string;
  at: Date;
  type: "sale";
  tool: string;
  /** What arrived, in USDC atomic units (6 decimals). Text, so no rounding. */
  amountUnits: string;
  payer: string | null;
  payTo: string;
  method: "signed" | "transfer";
}

export interface LedgerStore {
  /** Returns false when this payment is already in the ledger. */
  add(entry: LedgerEntry): Promise<boolean>;
  /** Oldest first, starting at `since` (included). */
  list(since: Date, limit: number): Promise<LedgerEntry[]>;
}

export class MongoLedger implements LedgerStore {
  constructor(private collection: Collection<LedgerEntry>) {}

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndex({ at: 1, _id: 1 });
  }

  async add(entry: LedgerEntry): Promise<boolean> {
    try {
      await this.collection.insertOne(entry);
      return true;
    } catch (err: any) {
      if (err?.code === 11000) return false;
      throw err;
    }
  }

  list(since: Date, limit: number): Promise<LedgerEntry[]> {
    return this.collection.find({ at: { $gte: since } }).sort({ at: 1, _id: 1 }).limit(limit).toArray();
  }
}

/** Used when there is no database, one JSON line per sale. */
export class FileLedger implements LedgerStore {
  private entries = new Map<string, LedgerEntry>();

  constructor(private filePath: string) {
    if (!fs.existsSync(filePath)) return;
    for (const line of fs.readFileSync(filePath, "utf-8").split("\n").filter(Boolean)) {
      const entry = JSON.parse(line);
      this.entries.set(entry._id, { ...entry, at: new Date(entry.at) });
    }
  }

  async add(entry: LedgerEntry): Promise<boolean> {
    if (this.entries.has(entry._id)) return false;
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.appendFileSync(this.filePath, JSON.stringify(entry) + "\n", "utf-8");
    this.entries.set(entry._id, entry);
    return true;
  }

  async list(since: Date, limit: number): Promise<LedgerEntry[]> {
    return [...this.entries.values()]
      .filter((e) => e.at >= since)
      .sort((a, b) => a.at.getTime() - b.at.getTime() || (a._id < b._id ? -1 : 1))
      .slice(0, limit);
  }
}

let ledger: LedgerStore | undefined;

export function setLedger(store: LedgerStore | undefined): void {
  ledger = store;
}

export function getLedger(): LedgerStore {
  return (ledger ??= new FileLedger(path.join(DATA_DIR, "ledger.jsonl")));
}

/** Never throws: the caller has already paid, so a ledger problem must not cost them their result. */
export async function recordSale(sale: {
  txHash: string;
  tool: string;
  amountUnits: string;
  payer?: string | null;
  payTo: string;
  method: LedgerEntry["method"];
}): Promise<void> {
  const entry: LedgerEntry = {
    _id: sale.txHash.toLowerCase(),
    at: new Date(),
    type: "sale",
    tool: sale.tool,
    amountUnits: sale.amountUnits,
    payer: sale.payer?.toLowerCase() ?? null,
    payTo: sale.payTo.toLowerCase(),
    method: sale.method,
  };
  try {
    await getLedger().add(entry);
  } catch (err: any) {
    // The whole line goes to the server log, so it can be put back by hand.
    console.error(`[ledger] NOT SAVED ${JSON.stringify(entry)}:`, err?.message || err);
  }
}

const cell = (value: string) => {
  // A leading = + - @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function ledgerCsv(entries: LedgerEntry[]): string {
  const rows = entries.map((e) =>
    [
      e.at.toISOString(), e.type, cell(e.tool), formatUnits(BigInt(e.amountUnits), 6), "USDC",
      cell(e.payer ?? ""), cell(e.payTo), cell(e._id), e.method,
    ].join(","),
  );
  return ["date_utc,type,tool,amount,currency,paid_by,paid_to,transaction,method", ...rows].join("\r\n") + "\r\n";
}
