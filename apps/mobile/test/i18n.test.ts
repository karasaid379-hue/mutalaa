// Tests for src/lib/i18n (A21.6): t() and the explicit Turkish letter case. They must also pass with
// LANG=tr_TR.UTF-8.
import { describe, expect, it } from '@jest/globals';

import { t, trLower, trUpper } from '../src/lib/i18n';
import { tr } from '../src/lib/i18n/tr';

describe('t()', () => {
  it('returns the Turkish text of a key', () => {
    expect(t('tab.kutuphane')).toBe('Kütüphane');
    expect(t('genel.hazirlaniyor')).toBe('Hazırlanıyor');
    expect(t('genel.okumayaDon')).toBe('Okumaya dön');
    expect(t('hata.kutuphaneyeGit')).toBe("Kütüphane'ye git");
  });

  it('replaces every occurrence of a parameter', () => {
    // No message has a parameter yet, so the test borrows a key.
    const messages = tr as unknown as Record<string, string>;
    const original = messages['tab.oku']!;
    messages['tab.oku'] = '{ad} ve {ad}: {sayi}';
    try {
      expect(t('tab.oku', { ad: 'deneme', sayi: 3 })).toBe('deneme ve deneme: 3');
    } finally {
      messages['tab.oku'] = original;
    }
  });

  it('has no empty or decomposed message', () => {
    for (const message of Object.values(tr)) {
      expect(message).not.toBe('');
      expect(message).toBe(message.normalize('NFC'));
    }
  });
});

describe('trLower and trUpper', () => {
  it.each([
    ['IŞIK', 'ışık'],
    ['İSTANBUL', 'istanbul'],
    ['IĞDIR', 'ığdır'],
  ])('lowers %s', (input, expected) => {
    expect(trLower(input)).toBe(expected);
  });

  it.each([
    ['ışık', 'IŞIK'],
    ['istanbul', 'İSTANBUL'],
  ])('uppers %s', (input, expected) => {
    expect(trUpper(input)).toBe(expected);
  });

  it('turns a decomposed dotted capital I into a plain i', () => {
    expect(trLower('I\u0307')).toBe('i');
  });

  it('keeps the circumflex letters', () => {
    expect(trLower('Â Î Û â î û')).toBe('â î û â î û');
    expect(trUpper('â î û')).toBe('Â Î Û');
  });

  it('does not change Arabic text', () => {
    // Synthetic letters, not a quotation.
    const arabic = '\u0628\u064E\u0627\u0628\u0652 \u062A\u0651\u064E';
    expect(trLower(arabic)).toBe(arabic);
    expect(trUpper(arabic)).toBe(arabic);
  });
});
