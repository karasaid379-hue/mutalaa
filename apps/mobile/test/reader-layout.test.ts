// The arrangement of the reader for a form and a width, and which translation is shown (A24.5). Pure.
import { describe, expect, it } from '@jest/globals';

import './router-setup';

import { shownMeal } from '../src/features/reader/hooks/useMeals';
import { columnWidth, readerLayout } from '../src/features/reader/layout';

describe('the layout of the reader', () => {
  it.each([
    [360, ['sayfa'], false],
    [599, ['sayfa'], false],
    [600, ['sayfa'], true],
    [899, ['sayfa'], true],
    [900, ['sayfa'], true],
  ])('at %i dp the mushaf form is one page', (width, panes, centered) => {
    expect(readerLayout('mushaf', width, 'meal', 1)).toEqual({ panes, tabs: false, centered });
  });

  it('puts the meal behind tabs below 900 dp', () => {
    expect(readerLayout('mushaf_meal', 360, 'sayfa', 1)).toEqual({
      panes: ['sayfa'],
      tabs: true,
      centered: false,
    });
    expect(readerLayout('mushaf_meal', 899, 'meal', 1)).toEqual({
      panes: ['meal'],
      tabs: true,
      centered: true,
    });
  });

  it('puts the meal left of the page from 900 dp', () => {
    expect(readerLayout('mushaf_meal', 900, 'sayfa', 1.49)).toEqual({
      panes: ['meal', 'sayfa'],
      tabs: false,
      centered: true,
    });
  });

  it('keeps one column at the accessibility sizes of the system font', () => {
    expect(readerLayout('mushaf_meal', 1200, 'meal', 1.5)).toEqual({
      panes: ['meal'],
      tabs: true,
      centered: true,
    });
  });

  it('shows ayah by ayah in one column at every width', () => {
    for (const width of [360, 700, 1200]) {
      expect(readerLayout('ayet_ayet', width, 'sayfa', 1)).toMatchObject({
        panes: ['ayetler'],
        tabs: false,
      });
    }
  });

  it('widens a column with the letters', () => {
    const one = { arabic: 1, turkish: 1 };
    expect(columnWidth('sayfa', one)).toBe(600);
    expect(columnWidth('meal', one)).toBe(576);
    expect(columnWidth('ayetler', one)).toBe(600);
    expect(columnWidth('meal', { arabic: 1, turkish: 1.5 })).toBe(864);
    expect(columnWidth('ayetler', { arabic: 1, turkish: 1.5 })).toBe(864);
  });
});

describe('the translation that is shown', () => {
  it('is the chosen one, or another when the content does not have it', () => {
    expect(shownMeal('elmalili', ['elmalili', 'elmalili-sade'])).toBe('elmalili');
    expect(shownMeal('elmalili-sade', ['elmalili'])).toBe('elmalili');
  });

  it('is none without any, and unknown while the content has not answered', () => {
    expect(shownMeal('elmalili', [])).toBeNull();
    expect(shownMeal('elmalili', undefined)).toBeUndefined();
  });
});
