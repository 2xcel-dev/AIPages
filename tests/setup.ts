/**
 * Global test setup: loads environment variables from .env (if present)
 * before any test modules are imported. This is critical because src/config.ts
 * reads env vars at module-load time.
 *
 * Usage: npx tsx --import ./tests/setup.ts --test tests/*.test.ts
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { config } from "dotenv";
config();
process.env.NODE_ENV = "test";

// Test files run side by side, so each gets its own data folder and never touches the real one.
process.env.AIPAGES_DATA_DIR = mkdtempSync(path.join(tmpdir(), "aipages-test-"));
process.on("exit", () => rmSync(process.env.AIPAGES_DATA_DIR!, { recursive: true, force: true }));

export {};
