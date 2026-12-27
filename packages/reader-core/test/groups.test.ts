import { AYAH_TOTAL, ayahAt } from '@mutalaa/anchors';
import { describe, expect, it } from 'vitest';
import { ayahGroups, GROUP_AYAHS, PAGE_COUNT, pageOfAyah, pageRange } from '../src/index.js';

describe('ayahGroups', () => {
  const groups = ayahGroups();

  it('holds every ayah once, in order, and no group crosses a surah', () => {
    let next = 1;
    for (const [i, group] of groups.entries()) {
      expect(group.page).toBe(i + 1);
      expect(group.first).toBe(next);
      expect(group.last - group.first).toBeLessThan(GROUP_AYAHS);
      expect(ayahAt(group.last).sure).toBe(ayahAt(group.first).sure);
      next = group.last + 1;
    }
    expect(next).toBe(AYAH_TOTAL + 1);
  });

  // The groups are read like pages: the page functions must take them.
  it('has no more groups than the mushaf has pages', () => {
    expect(groups.length).toBeLessThanOrEqual(PAGE_COUNT);
    expect(pageRange(groups, groups.length)!.last).toBe(AYAH_TOTAL);
    expect(pageOfAyah(groups, 8)).toBe(2);
  });

  it('refuses a size that is not a whole positive number', () => {
    expect(() => ayahGroups(0)).toThrow(RangeError);
  });
});
