/**
 * AUS Schema Sanitizer Service
 * Ported faithfully from agent-utility-services (Engine: schema-sanitizer)
 * Hardened with prototype pollution defense, recursion depth bounding,
 * circular reference cycle detection, and array support.
 */

export interface SchemaSanitizerRequest {
  data: Record<string, unknown>;
  rules?: {
    stripHtml?: boolean;
    maskFields?: string[];
  };
}

export interface SchemaSanitizerResult {
  success: boolean;
  utility: "schema-sanitizer";
  request_id: string;
  sanitized_at: string;
  analysis: {
    original_keys_count: number;
    sanitized_keys: string[];
  };
  data: Record<string, unknown>;
  error?: string;
}

const MAX_RECURSION_DEPTH = 20;
const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function sanitizeSchema(req: SchemaSanitizerRequest): SchemaSanitizerResult {
  const payload = req?.data;
  const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return {
      success: false,
      utility: "schema-sanitizer",
      request_id: requestId,
      sanitized_at: new Date().toISOString(),
      analysis: {
        original_keys_count: 0,
        sanitized_keys: [],
      },
      data: {},
      error: "Invalid input: 'data' must be a valid non-null JSON object.",
    };
  }

  const rawMaskFields = Array.isArray(req?.rules?.maskFields) ? req.rules.maskFields : [];
  const maskFields = new Set(
    rawMaskFields
      .filter((f): f is string => typeof f === "string")
      .map((f) => f.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_")),
  );
  const stripHtml = req?.rules?.stripHtml !== false;
  const activeAncestors = new Set<object>([payload]);

  const cleanValue = (val: unknown, depth: number): unknown => {
    if (depth > MAX_RECURSION_DEPTH) {
      return "[Max Depth Reached]";
    }

    if (typeof val === "string") {
      return stripHtml ? val.replace(/<[^>]*>/gm, "").trim() : val.trim();
    }

    if (Array.isArray(val)) {
      if (activeAncestors.has(val)) {
        return "[Circular Reference]";
      }
      activeAncestors.add(val);
      try {
        return val.map((item) => cleanValue(item, depth + 1));
      } finally {
        activeAncestors.delete(val);
      }
    }

    if (typeof val === "object" && val !== null) {
      if (activeAncestors.has(val)) {
        return "[Circular Reference]";
      }
      activeAncestors.add(val);
      try {
        return cleanObject(val as Record<string, unknown>, depth + 1);
      } finally {
        activeAncestors.delete(val);
      }
    }

    return val;
  };

  const cleanObject = (obj: Record<string, unknown>, depth = 0): Record<string, unknown> => {
    if (depth > MAX_RECURSION_DEPTH) {
      return {};
    }

    const cleaned: Record<string, unknown> = Object.create(null);

    for (const [key, val] of Object.entries(obj)) {
      if (DANGEROUS_KEYS.has(key)) {
        continue; // Block prototype pollution vectors
      }

      const sanitizedKey = key.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
      if (!sanitizedKey || DANGEROUS_KEYS.has(sanitizedKey)) {
        continue;
      }

      if (maskFields.has(sanitizedKey)) {
        cleaned[sanitizedKey] = "********";
      } else {
        cleaned[sanitizedKey] = cleanValue(val, depth);
      }
    }
    return { ...cleaned };
  };

  try {
    const sanitized = cleanObject(payload);

    return {
      success: true,
      utility: "schema-sanitizer",
      request_id: requestId,
      sanitized_at: new Date().toISOString(),
      analysis: {
        original_keys_count: Object.keys(payload).length,
        sanitized_keys: Object.keys(sanitized),
      },
      data: { ...sanitized },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      utility: "schema-sanitizer",
      request_id: requestId,
      sanitized_at: new Date().toISOString(),
      analysis: {
        original_keys_count: 0,
        sanitized_keys: [],
      },
      data: {},
      error: `Sanitization error: ${message}`,
    };
  }
}
