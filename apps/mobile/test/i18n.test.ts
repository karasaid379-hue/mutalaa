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

  it('calls a failure "sorun" and addresses the reader as "sen"', () => {
    expect(t('hata.baslik')).toBe('Bir sorun oluştu');
    expect(t('bulunamadi.aciklama')).toBe('Aradığın sayfa bulunamadı.');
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

  // Decomposed input: i or I followed by combining marks.
  it.each([
    ['I\u0302', '\u00EE'],
    ['I\u0301', '\u00ED'],
    ['i\u0302', '\u00EE'],
    ['i\u0307', 'i'],
    ['KI\u0302I', 'k\u00EE\u0131'],
  ])('lowers the decomposed %j', (input, expected) => {
    expect(trLower(input)).toBe(expected);
  });

  it.each([
    ['i\u0307', '\u0130'],
    ['I\u0307', '\u0130'],
    ['i\u0302', '\u00CE'],
    ['I\u0302', '\u00CE'],
    ['di\u0307n', 'D\u0130N'],
  ])('uppers the decomposed %j', (input, expected) => {
    expect(trUpper(input)).toBe(expected);
  });

  it('composes nothing but the i and I sequences', () => {
    expect(trLower('e\u0301')).toBe('e\u0301');
    // Synthetic letters that NFC would change: alef + hamza above, and shadda written before fatha.
    for (const arabic of ['\u0627\u0654', '\u0628\u0651\u064E', 'I\u0302 \u0627\u0654']) {
      expect(arabic).not.toBe(arabic.normalize('NFC'));
    }
    expect(trLower('\u0627\u0654 \u0628\u0651\u064E')).toBe('\u0627\u0654 \u0628\u0651\u064E');
    expect(trUpper('\u0627\u0654 \u0628\u0651\u064E')).toBe('\u0627\u0654 \u0628\u0651\u064E');
    expect(trLower('I\u0302 \u0627\u0654')).toBe('\u00EE \u0627\u0654');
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
