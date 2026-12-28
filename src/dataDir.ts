import path from "node:path";

/** Where local files are kept. AIPAGES_DATA_DIR can point at a disk that survives redeploys; tests give each file its own. */
export const DATA_DIR = path.resolve(process.env.AIPAGES_DATA_DIR || ".data");
