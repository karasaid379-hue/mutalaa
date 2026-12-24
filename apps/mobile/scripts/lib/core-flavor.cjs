// The build type of a pack file, from the file itself (pack_meta.flavor). For metro.config.js and fetch-core.mjs:
// core.json does not name it, and a pair of another build type would open in no app of this one.
const { existsSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

/** Null when there is no readable pack at `path`. */
exports.coreFlavor = (path) => {
  if (!existsSync(path)) return null;
  let db;
  try {
    db = new DatabaseSync(path, { readOnly: true });
    return db.prepare("SELECT value FROM pack_meta WHERE key = 'flavor'").get()?.value ?? null;
  } catch {
    return null;
  } finally {
    db?.close();
  }
};
