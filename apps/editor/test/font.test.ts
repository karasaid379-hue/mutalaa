// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Amiri Quran 1.003 from google/fonts commit 6c1dbe27dcf7d817d4b62cec033ba77fa8e2a5ec (A15 Tedarik).
// The panel copy must stay byte for byte equal to the downloaded source file.
const EXPECTED_SIZE = 136920;
const EXPECTED_SHA256 = 'e2a47644762d16bdfb6d33e0d8db8c6ff30beae84150ef5a705316bbd829455c';

// Scheherazade New 4.500 from the same google/fonts commit (BC-91): fallback for U+FD40-FD4F.
const SCH_SIZE = 331504;
const SCH_SHA256 = '794bac8dc9e83d1d620bc471ea694f5f31d0965ce8006490a79dfc51a2d283b3';

/** Minimal sfnt cmap reader (formats 4 and 12); reads data only, never executes it. */
function cmapCodePoints(bytes: Buffer): Set<number> {
  const numTables = bytes.readUInt16BE(4);
  let cmapOffset = -1;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + 16 * i;
    if (bytes.toString('latin1', rec, rec + 4) === 'cmap') cmapOffset = bytes.readUInt32BE(rec + 8);
  }
  if (cmapOffset < 0) return new Set();
  const subtables = bytes.readUInt16BE(cmapOffset + 2);
  const cps = new Set<number>();
  for (let i = 0; i < subtables; i++) {
    const rec = cmapOffset + 4 + 8 * i;
    const platform = bytes.readUInt16BE(rec);
    const encoding = bytes.readUInt16BE(rec + 2);
    if (!(platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10)))) continue;
    const st = cmapOffset + bytes.readUInt32BE(rec + 4);
    const format = bytes.readUInt16BE(st);
    if (format === 4) {
      const segCount = bytes.readUInt16BE(st + 6) / 2;
      const endBase = st + 14;
      const startBase = endBase + 2 * segCount + 2;
      for (let s = 0; s < segCount; s++) {
        const start = bytes.readUInt16BE(startBase + 2 * s);
        const end = bytes.readUInt16BE(endBase + 2 * s);
        if (start === 0xffff) continue;
        for (let c = start; c <= end; c++) cps.add(c);
      }
    } else if (format === 12) {
      const groups = bytes.readUInt32BE(st + 12);
      for (let g = 0; g < groups; g++) {
        const start = bytes.readUInt32BE(st + 16 + 12 * g);
        const end = bytes.readUInt32BE(st + 20 + 12 * g);
        for (let c = start; c <= end; c++) cps.add(c);
      }
    }
  }
  return cps;
}

const honorificRange = Array.from({ length: 16 }, (_, i) => 0xfd40 + i);

describe('Amiri Quran font copy', () => {
  const bytes = readFileSync(new URL('../public/fonts/AmiriQuran-Regular.ttf', import.meta.url));

  it('has the recorded size', () => {
    expect(bytes.length).toBe(EXPECTED_SIZE);
  });

  it('has the recorded SHA-256', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(EXPECTED_SHA256);
  });

  it('ships the OFL licence next to the font', () => {
    const licence = readFileSync(new URL('../public/fonts/OFL.txt', import.meta.url), 'utf8');
    expect(licence).toContain('SIL OPEN FONT LICENSE');
  });

  it('has U+FDFA but none of U+FD40-FD4F (BC-91: the reason for the fallback font)', () => {
    const cps = cmapCodePoints(bytes);
    expect(cps.has(0xfdfa)).toBe(true);
    expect(honorificRange.filter((c) => cps.has(c))).toEqual([]);
  });
});

describe('Scheherazade New fallback font copy (BC-91)', () => {
  const bytes = readFileSync(
    new URL('../public/fonts/ScheherazadeNew-Regular.ttf', import.meta.url),
  );

  it('has the recorded size and SHA-256', () => {
    expect(bytes.length).toBe(SCH_SIZE);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(SCH_SHA256);
  });

  it('ships its own OFL licence next to the font', () => {
    const licence = readFileSync(
      new URL('../public/fonts/OFL-ScheherazadeNew.txt', import.meta.url),
      'utf8',
    );
    expect(licence).toContain('SIL Open Font License');
    expect(licence).toContain('Scheherazade');
  });

  it('covers every code point of U+FD40-FD4F plus U+FD3E, U+FD3F and U+FDFA', () => {
    const cps = cmapCodePoints(bytes);
    const missing = [...honorificRange, 0xfd3e, 0xfd3f, 0xfdfa].filter((c) => !cps.has(c));
    expect(missing.map((c) => c.toString(16))).toEqual([]);
  });
});

describe('--font-quran stack (BC-91)', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

  it('declares both @font-face families from /fonts/', () => {
    expect(css).toMatch(/font-family:\s*'Amiri Quran'/);
    expect(css).toMatch(/font-family:\s*'Scheherazade New'/);
    expect(css).toContain("url('/fonts/ScheherazadeNew-Regular.ttf')");
  });

  it('puts Amiri Quran first and Scheherazade New as the fallback', () => {
    const match = /--font-quran:\s*([^;]+);/.exec(css);
    expect(match).not.toBeNull();
    const families = match![1]!.split(',').map((f) => f.trim());
    expect(families).toEqual(["'Amiri Quran'", "'Scheherazade New'", 'serif']);
  });
});
