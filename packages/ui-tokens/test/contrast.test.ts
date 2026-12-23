// Contrast rules (A22.3; Tasarım sistemi 2 ve 9, Test stratejisi 11).
import { describe, expect, it } from 'vitest';
import {
  colorOf,
  composite,
  contrastReport,
  generate,
  parseHex,
  ratio,
  semanticProblems,
  TokenError,
  type ThemeKey,
} from '../src/generate';
import { loadSchema, loadTokens } from './load';

const tokens = loadTokens();
const report = contrastReport(tokens);
const of = (on: string, arka: string, theme: ThemeKey) =>
  ratio(parseHex(colorOf(tokens, theme, on)), parseHex(colorOf(tokens, theme, arka)));

describe('the real tokens', () => {
  it('breaks no rule', () => {
    expect(report.problems).toEqual([]);
    expect(semanticProblems(tokens)).toEqual([]);
  });

  it.each([
    ['metin', [16.3, 13.2, 13.8]],
    ['baglanti', [7.7, 6.8, 8.4]],
    ['etkin', [5.7, 5.9, 8.6]],
    ['isaret', [6.6, 6.3, 6.1]],
    ['altin-metin', [4.7, 5.1, 9.0]],
    ['sus', [3.0, 3.3, 9.0]],
  ] as const)('%s on the surface matches the documents', (name, expected) => {
    const shown = tokens.temalar.map((theme) => Number(of(name, 'yuzey', theme).toFixed(1)));
    expect(shown).toEqual(expected);
  });

  it('keeps the two-decimal value of the light gold ornament', () => {
    expect(of('sus', 'yuzey', 'kagit').toFixed(2)).toBe('2.96');
  });

  it('covers every text colour on every ground in every theme', () => {
    const grounds = 5 + Object.keys(tokens.renk.vurgu).length;
    expect(report.matrix).toHaveLength(tokens.metinRenkleri.length * grounds * 3);
    expect(report.matrix.filter((row) => row.forbidden)).toHaveLength(28);
    for (const row of report.matrix) expect(row.forbidden).toBe(row.ratio < 4.5);
  });

  it('computes every component state in the three themes', () => {
    const names = [...new Set(report.components.map((row) => row.ad))];
    for (const name of [
      'button.normal',
      'button.pressed',
      'button.disabled',
      'button.link.pressed',
      'button.icon.pressed',
      'button.icon.disabled',
      'dialog.title',
      'dialog.description',
      'dialog.close',
      'progress.filled',
      'progress.track',
      'switch.enabled.on',
      'switch.disabled',
      'select.text',
      'focus.ring',
      'badge.unverified',
    ]) {
      expect(names).toContain(name);
    }
    expect(report.components).toHaveLength(names.length * 3);
  });

  it('paints a translucent colour on its ground before comparing', () => {
    expect(composite([0, 0, 0], 0.2, [255, 255, 255])).toEqual([204, 204, 204]);
    const row = report.components.find((c) => c.ad === 'progress.filled' && c.theme === 'ahar')!;
    const primary = parseHex(colorOf(tokens, 'ahar', 'baglanti'));
    const track = composite(primary, 0.2, parseHex(colorOf(tokens, 'ahar', 'yuzey')));
    expect(row.ratio).toBeCloseTo(ratio(primary, track), 10);
    expect(row.ratio).toBeLessThan(of('baglanti', 'yuzey', 'ahar'));
  });
});

describe('a broken set stops the build', () => {
  const build = (change: (copy: ReturnType<typeof loadTokens>) => void) => () => {
    const copy = loadTokens();
    change(copy);
    return generate(copy, loadSchema());
  };

  it('compares the unrounded ratio: 4.468 is shown as 4.5 and still fails', () => {
    const value = of('etkin', 'secim', 'kagit');
    expect(value.toFixed(1)).toBe('4.5');
    expect(value).toBeLessThan(4.5);
    expect(build((t) => (t.yasak = t.yasak.filter((e) => e.on !== 'etkin')))).toThrow(
      /kagit: etkin \/ secim = 4\.468/,
    );
  });

  it('when a required pair falls below its threshold', () => {
    expect(build((t) => (t.renk['cizgi-guclu'] = t.renk.cizgi!))).toThrow(
      /cizgi-guclu \/ yuzey = .* < 3/,
    );
  });

  it('when a forbidden pair now passes and was not removed from the list', () => {
    expect(build((t) => t.yasak.push({ on: 'metin', arka: 'yuzey', temalar: ['kagit'] }))).toThrow(
      /esigi geciyor/,
    );
  });

  it('when a component state falls below its threshold', () => {
    expect(build((t) => (t.bilesen[0]!.on = 'baglanti'))).toThrow(TokenError);
  });

  it('when the gold ornament is used as a text colour', () => {
    expect(build((t) => t.metinRenkleri.push('sus'))).toThrow(/sus yalniz sus icindir/);
  });

  it('when a pair names a colour that does not exist', () => {
    expect(build((t) => (t.kontrast[0]!.on = 'yok'))).toThrow(/bilinmeyen renk: yok/);
  });
});
