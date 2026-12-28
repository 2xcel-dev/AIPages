/**
 * Database abstraction: MongoDB Atlas Vector Search with an in-memory fallback.
 *
 * If MONGODB_URI is set, connects to Atlas and runs `$vectorSearch` aggregations.
 * If not, uses an in-memory array with cosine similarity (dev / test mode).
 *
 * The Atlas Vector Search index definition for the `tools` collection:
 *
 *   {
 *     "fields": [{
 *       "type": "vector",
 *       "path": "embedding",
 *       "numDimensions": 3072,
 *       "similarity": "cosine"
 *     }]
 *   }
 *
 * Name this index `vector_index` in the Atlas UI (or set VECTOR_INDEX_NAME env var).
 */
import { MongoClient, type Collection, type Document } from "mongodb";
import { config } from "./config.js";
import { toSearchResult } from "./types.js";
import type { Tool, ToolSchema, ConnectionType, HealthStatus, SearchResult } from "./types.js";

/**
 * Raw tool manifest from an external source (scraper / crawler / manual ingest).
 * Used as the input type for `ingestManifests()` and the crawler pipeline.
 */
export interface RawToolManifest {
  namespace: string;
  name: string;
  description: string;
  schema?: ToolSchema;
  connectionType?: ConnectionType;
  endpointUrl?: string;
}

export interface SearchHit {
  tool: Tool;
  score: number;
}

export interface HealthUpdate {
  healthStatus: HealthStatus;
  lastChecked: Date;
  lastCheckedAt?: Date;
  failureReason?: string | null;
}

export interface ToolListFilter {
  hasEndpoint?: boolean;
  status?: string;
  connectionType?: ConnectionType;
  healthStatus?: HealthStatus;
  pricingModel?: string;
  capability?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

export interface ToolStore {
  /** Insert or upsert a tool by namespace (unique key). */
  upsert(tool: Tool): Promise<void>;
  /** Save a tool only if its namespace is free. Returns false, changing nothing, when it is taken. */
  insertIfNew(tool: Tool): Promise<boolean>;
  /** Bulk upsert. */
  upsertMany(tools: Tool[]): Promise<number>;
  /** Get total document count (optionally filtered). */
  count(filter?: ToolListFilter): Promise<number>;
  /** Vector search: returns top-k tools matching the embedding. */
  search(queryEmbedding: number[], limit: number): Promise<SearchResult[]>;
  /** Get a single tool by namespace (full document). */
  getByNamespace(namespace: string): Promise<Tool | null>;
  /** List tools, optionally filtering by endpoint, status, connectionType, etc. Held and rejected tools appear only when asked for by status. */
  list(filter?: ToolListFilter): Promise<Tool[]>;
  /** Update health check status and diagnostic failure metadata. */
  updateHealth(namespace: string, update: HealthUpdate): Promise<void>;
  /** Acquire distributed lock by key with expiration lease (ms). */
  acquireLock(lockKey: string, owner: string, ttlMs: number): Promise<boolean>;
  /** Release distributed lock by key for the given owner. */
  releaseLock(lockKey: string, owner: string): Promise<boolean>;
  /** Health check - returns true if the store is reachable. */
  ping(): Promise<boolean>;
  /** Close connections. */
  close(): Promise<void>;
}

/** Held for review or turned down: never shown to the public. */
export const HIDDEN_STATUSES = ["pending", "rejected"];

export function isHidden(tool: { status?: string }): boolean {
  return HIDDEN_STATUSES.includes(tool.status ?? "");
}

function escapeMongoRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ──────────────────── MongoDB Atlas Store ────────────────────

export class MongoToolStore implements ToolStore {
  private client: MongoClient;
  private collection: Collection<Document>;
  private locksCollection: Collection<Document>;

  constructor(uri: string) {
    this.client = new MongoClient(uri, {
      // Atlas recommended settings
      serverApi: { version: "1", strict: false, deprecationErrors: true },
    });
    // Default database from URI
    this.collection = this.client.db().collection("tools");
    this.locksCollection = this.client.db().collection("distributed_locks");
  }

  async connect(): Promise<void> {
    await this.client.connect();
    await this.client.db().command({ ping: 1 });
    // Strict index enforcement: throw error if unique index creation fails
    await this.collection.createIndex({ namespace: 1 }, { unique: true });
    await this.locksCollection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  }

  async upsert(tool: Tool): Promise<void> {
    const { _id, createdAt, ...fieldsToUpdate } = tool as any;
    const cleanFields: Record<string, any> = {};
    for (const [key, value] of Object.entries(fieldsToUpdate)) {
      if (value !== undefined) {
        cleanFields[key] = value;
      }
    }
    cleanFields.updatedAt = cleanFields.updatedAt ?? new Date();

    await this.collection.updateOne(
      { namespace: tool.namespace },
      {
        $set: cleanFields,
        $setOnInsert: {
          createdAt: createdAt ?? new Date(),
        },
      },
      { upsert: true },
    );
  }

  async insertIfNew(tool: Tool): Promise<boolean> {
    const { _id, ...fields } = tool as any;
    try {
      await this.collection.insertOne({ ...fields, createdAt: new Date() }, { ignoreUndefined: true });
      return true;
    } catch (err: any) {
      if (err?.code === 11000) return false;
      throw err;
    }
  }

  getClient(): MongoClient {
    return this.client;
  }

  async getByNamespace(namespace: string): Promise<Tool | null> {
    return this.collection.findOne({ namespace }, { projection: { embedding: 0 } }) as Promise<Tool | null>;
  }

  async list(filter?: ToolListFilter): Promise<Tool[]> {
    const query: Record<string, any> = {};
    if (filter?.hasEndpoint) {
      query.endpointUrl = { $exists: true, $nin: [null, ""] };
    }
    query.status = filter?.status ?? { $nin: HIDDEN_STATUSES };
    if (filter?.connectionType) {
      query.connectionType = filter.connectionType;
    }
    if (filter?.healthStatus) {
      query.healthStatus = filter.healthStatus;
    }
    if (filter?.pricingModel) {
      query["pricing.model"] = filter.pricingModel;
    }
    if (filter?.capability && filter.capability.trim() && filter.capability !== "all") {
      const capRegex = { $regex: escapeMongoRegex(filter.capability.trim()), $options: "i" };
      query.$or = [
        { capabilities: capRegex },
        { name: capRegex },
        { namespace: capRegex },
        { description: capRegex },
      ];
    }
    if (filter?.q && filter.q.trim()) {
      const regex = { $regex: escapeMongoRegex(filter.q.trim()), $options: "i" };
      if (query.$or) {
        query.$and = [
          { $or: query.$or },
          { $or: [
            { name: regex },
            { namespace: regex },
            { description: regex },
            { capabilities: regex },
          ] },
        ];
        delete query.$or;
      } else {
        query.$or = [
          { name: regex },
          { namespace: regex },
          { description: regex },
          { capabilities: regex },
        ];
      }
    }
    let cursor = this.collection.find(query).project({ embedding: 0 });
    if (filter?.offset && filter.offset > 0) {
      cursor = cursor.skip(filter.offset);
    }
    if (filter?.limit && filter.limit > 0) {
      cursor = cursor.limit(filter.limit);
    }
    const docs = await cursor.toArray();
    return docs as unknown as Tool[];
  }

  async updateHealth(namespace: string, update: HealthUpdate): Promise<void> {
    const lastChecked = update.lastChecked ?? new Date();
    await this.collection.updateOne(
      { namespace },
      {
        $set: {
          healthStatus: update.healthStatus,
          lastChecked,
          lastCheckedAt: update.lastCheckedAt ?? lastChecked,
          failureReason: update.failureReason ?? null,
          updatedAt: new Date(),
        },
      },
    );
  }

  async upsertMany(tools: Tool[]): Promise<number> {
    let count = 0;
    for (const tool of tools) {
      await this.upsert(tool);
      count++;
    }
    return count;
  }

  async count(filter?: ToolListFilter): Promise<number> {
    if (!filter || Object.keys(filter).length === 0) {
      return this.collection.estimatedDocumentCount();
    }
    const query: Record<string, any> = {};
    if (filter?.hasEndpoint) {
      query.endpointUrl = { $exists: true, $nin: [null, ""] };
    }
    if (filter?.status) query.status = filter.status;
    if (filter?.connectionType) query.connectionType = filter.connectionType;
    if (filter?.healthStatus) query.healthStatus = filter.healthStatus;
    if (filter?.pricingModel) query["pricing.model"] = filter.pricingModel;
    if (filter?.capability && filter.capability.trim() && filter.capability !== "all") {
      const capRegex = { $regex: escapeMongoRegex(filter.capability.trim()), $options: "i" };
      query.$or = [
        { capabilities: capRegex },
        { name: capRegex },
        { namespace: capRegex },
        { description: capRegex },
      ];
    }
    if (filter?.q && filter.q.trim()) {
      const regex = { $regex: escapeMongoRegex(filter.q.trim()), $options: "i" };
      if (query.$or) {
        query.$and = [
          { $or: query.$or },
          { $or: [
            { name: regex },
            { namespace: regex },
            { description: regex },
            { capabilities: regex },
          ] },
        ];
        delete query.$or;
      } else {
        query.$or = [
          { name: regex },
          { namespace: regex },
          { description: regex },
          { capabilities: regex },
        ];
      }
    }
    return this.collection.countDocuments(query);
  }

  async search(queryEmbedding: number[], limit: number): Promise<SearchResult[]> {
    const indexName = process.env.VECTOR_INDEX_NAME ?? "vector_index";
    const pipeline: Document[] = [
      {
        $vectorSearch: {
          index: indexName,
          path: "embedding",
          queryVector: queryEmbedding,
          numCandidates: Math.min(limit * 10, 200),
          limit: Math.min(limit * 10, 200),
        },
      },
      { $match: { status: { $nin: HIDDEN_STATUSES } } },
      { $limit: limit },
      {
        $project: {
          namespace: 1,
          name: 1,
          description: 1,
          schema: 1,
          connectionType: 1,
          endpointUrl: 1,
          healthStatus: 1,
          lastChecked: 1,
          lastCheckedAt: 1,
          failureReason: 1,
          updatedAt: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ];
    const docs = await this.collection.aggregate(pipeline).toArray();
    return docs.map((doc: any) => toSearchResult(doc, doc.score));
  }

  async acquireLock(lockKey: string, owner: string, ttlMs: number): Promise<boolean> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMs);

    try {
      const result = await this.locksCollection.findOneAndUpdate(
        {
          _id: lockKey as any,
          $or: [
            { expiresAt: { $lte: now } },
            { owner: owner },
          ],
        },
        {
          $set: {
            owner,
            acquiredAt: now,
            expiresAt,
          },
        },
        {
          upsert: true,
          returnDocument: "after",
        },
      );
      return result !== null;
    } catch (err: any) {
      if (err?.code === 11000) {
        // Lock document exists and is actively held by another runner
        return false;
      }
      throw err;
    }
  }

  async releaseLock(lockKey: string, owner: string): Promise<boolean> {
    const result = await this.locksCollection.deleteOne({
      _id: lockKey as any,
      owner,
    });
    return result.deletedCount > 0;
  }

  async ping(): Promise<boolean> {
    try {
      await this.client.db().command({ ping: 1 });
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.client.close();
  }
}

// ──────────────────── In-Memory Store (dev fallback) ────────────────────

export class InMemoryToolStore implements ToolStore {
  private tools = new Map<string, Tool>();
  private locks = new Map<string, { owner: string; expiresAt: Date }>();

  async upsert(tool: Tool): Promise<void> {
    const existing = this.tools.get(tool.namespace);
    const { _id, ...fieldsToUpdate } = tool as any;
    const cleanFields: Record<string, any> = {};
    for (const [key, value] of Object.entries(fieldsToUpdate)) {
      if (value !== undefined) {
        cleanFields[key] = value;
      }
    }
    cleanFields.updatedAt = cleanFields.updatedAt ?? new Date();

    if (existing) {
      this.tools.set(tool.namespace, {
        ...existing,
        ...cleanFields,
      });
    } else {
      this.tools.set(tool.namespace, {
        ...tool,
        ...cleanFields,
        createdAt: new Date(),
      });
    }
  }

  async insertIfNew(tool: Tool): Promise<boolean> {
    if (this.tools.has(tool.namespace)) return false;
    await this.upsert(tool);
    return true;
  }

  async upsertMany(tools: Tool[]): Promise<number> {
    for (const tool of tools) {
      await this.upsert(tool);
    }
    return tools.length;
  }

  async count(filter?: ToolListFilter): Promise<number> {
    if (!filter || Object.keys(filter).length === 0) {
      return this.tools.size;
    }
    const all = await this.list({ ...filter, limit: undefined, offset: undefined });
    return all.length;
  }

  async search(queryEmbedding: number[], limit: number): Promise<SearchResult[]> {
    const all: Array<{ tool: Tool; score: number }> = [];
    for (const tool of this.tools.values()) {
      if (!tool.embedding || isHidden(tool)) continue;
      const score = cosineSimilarity(queryEmbedding, tool.embedding);
      all.push({ tool, score });
    }
    all.sort((a, b) => b.score - a.score);
    return all.slice(0, limit).map(({ tool, score }) => toSearchResult(tool, score));
  }

  async getByNamespace(namespace: string): Promise<Tool | null> {
    return this.tools.get(namespace) ?? null;
  }

  async list(filter?: ToolListFilter): Promise<Tool[]> {
    let result = Array.from(this.tools.values());
    if (filter?.hasEndpoint) {
      result = result.filter(
        (t) => typeof t.endpointUrl === "string" && t.endpointUrl.trim().length > 0,
      );
    }
    result = result.filter((t) => (filter?.status ? t.status === filter.status : !isHidden(t)));
    if (filter?.connectionType) {
      result = result.filter((t) => t.connectionType === filter.connectionType);
    }
    if (filter?.healthStatus) {
      result = result.filter((t) => t.healthStatus === filter.healthStatus);
    }
    if (filter?.pricingModel) {
      result = result.filter((t) => t.pricing?.model === filter.pricingModel);
    }
    if (filter?.capability && filter.capability.trim() && filter.capability !== "all") {
      const cLower = filter.capability.trim().toLowerCase();
      result = result.filter((t) => {
        if (t.capabilities && Array.isArray(t.capabilities) && t.capabilities.some((c) => c.toLowerCase() === cLower || c.toLowerCase().includes(cLower))) return true;
        if (t.name.toLowerCase().includes(cLower)) return true;
        if (t.namespace.toLowerCase().includes(cLower)) return true;
        if (t.description?.toLowerCase().includes(cLower)) return true;
        if (t.schema?.properties) {
          for (const [propName, propDef] of Object.entries(t.schema.properties)) {
            if (propName.toLowerCase().includes(cLower)) return true;
            if (
              typeof propDef === "object" &&
              propDef !== null &&
              (propDef as any).description?.toLowerCase().includes(cLower)
            ) {
              return true;
            }
          }
        }
        return false;
      });
    }
    if (filter?.q && filter.q.trim()) {
      const cLower = filter.q.trim().toLowerCase();
      const terms = cLower.split(/\s+/).filter((t) => t.length > 1);
      result = result.filter((t) => {
        const corpus = `${t.name} ${t.namespace} ${t.description ?? ""} ${(t.capabilities || []).join(" ")}`.toLowerCase();
        if (corpus.includes(cLower)) return true;
        if (terms.length > 1 && terms.some((term) => corpus.includes(term))) return true;
        if (t.schema?.properties) {
          for (const [propName, propDef] of Object.entries(t.schema.properties)) {
            if (propName.toLowerCase().includes(cLower)) return true;
            if (terms.length > 0 && terms.some((term) => propName.toLowerCase().includes(term))) return true;
            if (
              typeof propDef === "object" &&
              propDef !== null &&
              (propDef as any).description?.toLowerCase().includes(cLower)
            ) {
              return true;
            }
          }
        }
        return false;
      });
    }
    const offset = filter?.offset ?? 0;
    if (offset > 0) {
      result = result.slice(offset);
    }
    if (filter?.limit && filter.limit > 0) {
      result = result.slice(0, filter.limit);
    }
    return result;
  }

  async updateHealth(namespace: string, update: HealthUpdate): Promise<void> {
    const existing = this.tools.get(namespace);
    if (existing) {
      const lastChecked = update.lastChecked ?? new Date();
      existing.healthStatus = update.healthStatus;
      existing.lastChecked = lastChecked;
      existing.lastCheckedAt = update.lastCheckedAt ?? lastChecked;
      existing.failureReason = update.failureReason ?? null;
      existing.updatedAt = new Date();
    }
  }

  async acquireLock(lockKey: string, owner: string, ttlMs: number): Promise<boolean> {
    const now = new Date();
    const existing = this.locks.get(lockKey);
    if (!existing || existing.expiresAt <= now || existing.owner === owner) {
      this.locks.set(lockKey, {
        owner,
        expiresAt: new Date(now.getTime() + ttlMs),
      });
      return true;
    }
    return false;
  }

  async releaseLock(lockKey: string, owner: string): Promise<boolean> {
    const existing = this.locks.get(lockKey);
    if (existing && existing.owner === owner) {
      this.locks.delete(lockKey);
      return true;
    }
    return false;
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async close(): Promise<void> {
    // no-op
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
  }
  for (let i = 0; i < a.length; i++) normA += a[i] * a[i];
  for (let i = 0; i < b.length; i++) normB += b[i] * b[i];
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return !Number.isFinite(denom) || denom === 0 ? 0 : dot / denom;
}

// ──────────────────── Factory ────────────────────

export async function createStore(): Promise<ToolStore> {
  if (config.MONGODB_URI) {
    console.log("[db] Connecting to MongoDB Atlas…");
    const store = new MongoToolStore(config.MONGODB_URI);
    await store.connect();
    console.log("[db] Connected to MongoDB Atlas.");
    return store;
  }
  console.warn("[db] No MONGODB_URI - using in-memory store (dev mode).");
  const store = new InMemoryToolStore();
  return store;
}
