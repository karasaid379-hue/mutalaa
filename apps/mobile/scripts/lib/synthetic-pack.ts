// Builds a synthetic pack with the real pack DDL: the placeholder core of make-fixture-core.mjs and the packs of the
// Jest tests. Every text reads "Deneme paragrafı N ..."; no Quran, hadith, tafsir or Risale text. Node runs this file
// by removing its types.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

interface KindFile {
  turler: Record<string, { desen: string; ddl: string[]; sonra: string[] }>;
}

export interface PackOptions {
  packId?: string;
  version?: string;
  flavor?: string;
  sources?: string[];
  units?: number;
  /** Values that replace the correct ones of pack_meta. */
  meta?: Record<string, string>;
  /** SQL that damages the finished pack. */
  damage?: string;
}

/**
 * Writes a pack to `path` and returns what a manifest row would say about it.
 * `ddlDir` is the sql folder of packages/content-schema.
 */
export function buildSyntheticPack(ddlDir: string, path: string, options: PackOptions = {}) {
  const { packId = 'core', version = '2026.12.1', flavor = 'dev', units = 3 } = options;
  const ddl = (name: string) => readFileSync(join(ddlDir, name), 'utf8');
  const kinds = JSON.parse(ddl('paketler.json')) as KindFile;
  const kind = Object.values(kinds.turler).find(({ desen }) => new RegExp(desen).test(packId));
  if (kind === undefined) throw new Error(`Bilinmeyen paket turu: ${packId}`);

  mkdirSync(dirname(path), { recursive: true });
  rmSync(path, { force: true });
  const db = new DatabaseSync(path);
  for (const file of kind.ddl) db.exec(ddl(file));
  const meta = {
    pack_id: packId,
    version,
    flavor,
    normalizer_version: '1.0',
    schema_version: '2',
    unit_count: String(units),
    ...options.meta,
  };
  for (const [key, value] of Object.entries(meta)) {
    db.prepare('INSERT INTO pack_meta VALUES (?, ?)').run(key, value);
  }
  for (const source of options.sources ?? ['test-yer-tutucu']) {
    db.prepare('INSERT INTO pack_source VALUES (?)').run(source);
  }
  for (let n = 1; n <= units; n += 1) {
    if (kind.ddl.includes('10-metin.sql')) {
      const text = `Deneme paragrafı ${n} (${packId})`;
      db.prepare(
        `INSERT INTO unit (rowid, anchor, kind, ord, label, text, content_hash)
         VALUES (?, ?, 'risale', ?, ?, ?, ?)`,
      ).run(n, `rn:test:p${n}`, n, `Deneme ${n}`, text, 'deneme');
    }
    const words = `deneme paragrafi ${n} ${packId.replaceAll('-', '')}`;
    if (kind.ddl.includes('20-arama.sql')) {
      db.prepare('INSERT INTO unit_search VALUES (?, ?, ?, NULL)').run(n, words, words);
    }
    if (kind.ddl.includes('21-arama-iceriksiz.sql')) {
      db.prepare('INSERT INTO unit_fts (rowid, tr_wide) VALUES (?, ?)').run(n, words);
    }
  }
  for (const file of kind.sonra) db.exec(ddl(file));
  if (options.damage) db.exec(options.damage);
  db.close();

  const bytes = readFileSync(path);
  return {
    packId,
    version,
    path,
    size_bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}
