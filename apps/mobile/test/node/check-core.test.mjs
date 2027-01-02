// Tests for the check of the Mushaf A line tables in the embedded core (A26.2). The layout is a small synthetic one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import {
  layoutRow,
  lineProblems,
  measurePages,
  percentile,
  readLayout,
} from '../../scripts/check-core.mjs';

const ddl = (name) =>
  readFileSync(new URL(import.meta.resolve(`@mutalaa/content-schema/sql/${name}`)), 'utf8');

const expected = {
  ...readLayout(),
  counts: {
    pages: 2,
    lines_per_page: 2,
    short_pages: [1],
    lines_per_short_page: 1,
    lines: 3,
    ayah_lines: 2,
    surah_headers: 1,
    basmala_lines: undefined,
    words: 2,
    marks_at_line_start: 1,
  },
};

function build(change = '') {
  const db = new DatabaseSync(':memory:');
  for (const name of ['10-metin.sql', '30-core.sql', '32-page-line.sql']) db.exec(ddl(name));
  const row = layoutRow(expected);
  const keys = Object.keys(row);
  db.prepare(`INSERT INTO page_layout (${keys}) VALUES (${keys.map(() => '?')})`).run(
    ...Object.values(row),
  );
  db.exec(`
    INSERT INTO quran_word VALUES ('q:2:1:1', 1, 1, 'Deneme', 'deneme', 0, 6), ('q:2:2:1', 2, 1, 'Deneme', 'deneme', 0, 6);
    INSERT INTO unit (anchor, kind, ord, ayah_first, ayah_last, label, text, content_hash)
      VALUES ('q:2:1', 'ayet', 1, 1, 1, 'Deneme 1', 'Deneme', 'x'), ('q:2:2', 'ayet', 2, 2, 2, 'Deneme 2', 'Deneme', 'x');
    INSERT INTO page_line VALUES
      (1, 1, 'ayet', NULL, 'q:2:1:1', 'q:2:1:1', NULL, 0, 900),
      (2, 1, 'sure_adi', 2, NULL, NULL, NULL, 1, NULL),
      (2, 2, 'ayet', NULL, 'q:2:2:1', 'q:2:2:1', 'q:2:1', 0, 900);
    ${change}`);
  return db;
}

test('a complete layout has no problem and every page can be read', () => {
  const db = build();
  assert.deepEqual(lineProblems(db, expected), []);
  assert.equal(measurePages(db, 2).length, 6);
});

for (const [name, change, pattern] of [
  ['a missing table', 'DROP TABLE page_layout', /1 tablo, beklenen 2/],
  ['no layout row', 'DELETE FROM page_layout', /page_layout satiri: 0/],
  [
    'another font',
    `UPDATE page_layout SET font_sha256 = '${'0'.repeat(64)}'`,
    /page_layout\.font_sha256/,
  ],
  ['a missing line', 'DELETE FROM page_line WHERE page = 2 AND line = 1', /sayfa 2: 1 satir/],
  ['a gap in the numbers', 'UPDATE page_line SET line = 3 WHERE page = 2 AND line = 2', /sayfa 2/],
  ['a lost mark', 'UPDATE page_line SET start_mark_ayah = NULL', /satir basi isareti: 0/],
  [
    'a line on the wrong page with the same total',
    'UPDATE page_line SET page = 1, line = 2 WHERE page = 2 AND line = 1',
    /sayfa 1: 2 satir[\s\S]*sayfa 2: 1 satir/,
  ],
]) {
  test(`${name} is reported`, () => {
    assert.match(lineProblems(build(change), expected).join('\n'), pattern);
  });
}

test('the percentile takes the nearest rank', () => {
  const values = Array.from({ length: 20 }, (_, i) => 20 - i);
  assert.equal(percentile(values, 0.95), 19);
  assert.equal(percentile([7], 0.95), 7);
});
