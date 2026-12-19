// Hadith units in the panel (A19.9, K-53): script and direction of Arabic hadith text and Turkish translations, the
// hadith part of the unit detail, and the text review of a source that keeps its text. Texts are made up
// ("Deneme paragrafı 1"); the Arabic sample is a letter sequence from code points, never hadith text.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { components } from '@/api/schema';
import { tr } from '@/i18n/tr';
import { trc } from '@/i18n/tr-catalog';
import { trOcr } from '@/i18n/tr-ocr';
import { textLangAttrs, unitTextLang } from '@/review/rules';
import { Component as QueueOcr } from '@/screens/queue-ocr';
import { ok, useFakeApi } from './fake-api';
import { page, session, signedIn, unitDetail } from './fixtures';
import { ARABIC_SAMPLE, unitItem, unitPage } from './fixtures-catalog';
import { DECIDED, ocrDetail, ocrHandlers, ocrItem } from './fixtures-ocr';
import { renderApp, renderInRouter } from './render-app';

type Unit = components['schemas']['UnitDetail'];
type Hadith = components['schemas']['HadithDetail'];

const AR_ANCHOR = 'h:deneme:1';
const TR_ANCHOR = 'ht:deneme-tr:deneme:1';

function hadithInfo(over: Partial<Hadith> = {}): Hadith {
  return {
    konum: { kitap_no: 3, kitap_adi: 'Deneme kitabı', bab_no: 7, bab_adi: 'Deneme bâbı' },
    numaralar: [
      { sistem: 'kaynak-baski', numara: '12', iliski: 'tam', ord: 0 },
      { sistem: 'deneme-sistemi', numara: '12.5', iliski: 'birlesik', ord: 1 },
    ],
    karsiliklar: [TR_ANCHOR],
    ...over,
  };
}

function arabicHadith(over: Partial<Unit> = {}): Unit {
  return unitDetail({
    anchor: AR_ANCHOR,
    kind: 'hadis',
    source: 'test-hadis-ar',
    kaynak_tur: 'hadis',
    metin: ARABIC_SAMPLE,
    duzeltilebilir: true,
    metin_degismez: true,
    hadis: hadithInfo(),
    ...over,
  });
}

function translation(over: Partial<Unit> = {}): Unit {
  return unitDetail({
    anchor: TR_ANCHOR,
    kind: 'hadis_ceviri',
    source: 'test-hadis-tr',
    kaynak_tur: 'hadis_ceviri',
    metin: 'Deneme paragrafı 1',
    duzeltilebilir: true,
    metin_degismez: false,
    hadis: hadithInfo({ karsiliklar: [AR_ANCHOR] }),
    ...over,
  });
}

describe('unit text language', () => {
  it('reads the language from the unit kind and the source kind', () => {
    expect(unitTextLang({ kind: 'hadis' })).toBe('ar');
    expect(unitTextLang({ kind: 'ayet' })).toBe('ar');
    expect(unitTextLang({ kind: 'meal', kaynak_tur: 'kuran_metni' })).toBe('ar');
    expect(unitTextLang({ kind: 'hadis_ceviri' })).toBe('tr');
    expect(unitTextLang({ kind: 'risale', kaynak_tur: 'risale' })).toBeNull();
  });

  it('gives lang and dir only for a known language', () => {
    expect(textLangAttrs('ar')).toEqual({ lang: 'ar', dir: 'rtl' });
    expect(textLangAttrs('tr')).toEqual({ lang: 'tr', dir: 'ltr' });
    expect(textLangAttrs(null)).toEqual({});
  });
});

describe('units screen: hadith units', () => {
  const fake = useFakeApi();

  it('draws an Arabic hadith right to left and a translation as Turkish text in the list', async () => {
    signedIn(fake);
    fake.get(
      '/api/v1/units',
      ok(
        unitPage([
          unitItem({
            anchor: AR_ANCHOR,
            kind: 'hadis',
            source: 'test-hadis-ar',
            metin: ARABIC_SAMPLE,
          }),
          unitItem({ anchor: TR_ANCHOR, kind: 'hadis_ceviri', source: 'test-hadis-tr' }),
        ]),
      ),
    );
    renderApp(fake, '/birimler');
    const list = await screen.findByRole('region', { name: trc.units.listLabel });
    const items = await within(list).findAllByRole('listitem');
    const arabic = items[0]!.querySelector('[lang="ar"]');
    expect(arabic).toHaveAttribute('dir', 'rtl');
    expect(arabic?.textContent).toBe(ARABIC_SAMPLE);
    const turkish = within(items[1]!).getByText('Deneme paragrafı 1');
    expect(turkish).toHaveAttribute('lang', 'tr');
    expect(turkish).toHaveAttribute('dir', 'ltr');
    expect(items[1]!.querySelector('[lang="ar"]')).toBeNull();
    expect(within(items[0]!).getByText(trc.unitKind.hadis)).toBeInTheDocument();
    expect(within(items[1]!).getByText(trc.unitKind.hadis_ceviri)).toBeInTheDocument();
  });

  it('shows the Arabic hadith detail with its place, numbers and Turkish counterpart link', async () => {
    signedIn(fake);
    fake.get('/api/v1/units', ok(unitPage([])));
    fake.get('/api/v1/units/{anchor}', (call) =>
      ok(call.params.anchor === TR_ANCHOR ? translation() : arabicHadith()),
    );
    const { user, router } = renderApp(fake, '/birimler?birim=h%3Adeneme%3A1&kaynak=test-hadis-ar');

    const text = await screen.findByTestId('unit-text');
    const arabic = text.querySelector('[lang="ar"]');
    expect(arabic).toHaveAttribute('dir', 'rtl');
    expect(arabic?.textContent).toBe(ARABIC_SAMPLE);

    const section = await screen.findByTestId('hadith-section');
    const place = within(section).getByTestId('hadith-place');
    expect(place).toHaveTextContent('No 3 · Deneme kitabı');
    expect(place).toHaveTextContent('No 7 · Deneme bâbı');
    const rows = within(section).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('kaynak-baski');
    expect(rows[0]).toHaveTextContent(trc.hadith.relation.tam);
    expect(rows[1]).toHaveTextContent('12.5');
    expect(rows[1]).toHaveTextContent(trc.hadith.relation.birlesik);
    expect(
      within(section).getByRole('heading', { name: trc.hadith.translationsOfArabic }),
    ).toBeInTheDocument();

    // The text is locked: a note, no correction button; the link opens the counterpart and keeps the filters.
    expect(screen.getByText(trc.units.immutableNote)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: trc.units.correct })).not.toBeInTheDocument();
    await user.click(within(section).getByRole('link', { name: TR_ANCHOR }));
    await waitFor(() => {
      const search = new URLSearchParams(router.state.location.search);
      expect(search.get('birim')).toBe(TR_ANCHOR);
      expect(search.get('kaynak')).toBe('test-hadis-ar');
    });
  });

  it('moves focus to the title of the opened unit, announces it and keeps the list focus alone', async () => {
    signedIn(fake);
    fake.get('/api/v1/units', ok(unitPage([unitItem({ anchor: AR_ANCHOR, kind: 'hadis' })])));
    fake.get('/api/v1/units/{anchor}', (call) =>
      ok(call.params.anchor === TR_ANCHOR ? translation() : arabicHadith()),
    );
    const { user } = renderApp(fake, '/birimler?birim=h%3Adeneme%3A1');
    const section = await screen.findByTestId('hadith-section');
    // Opening a unit from the list does not take focus away from the list.
    expect(document.activeElement).not.toHaveAttribute('id', 'unit-anchor');
    await user.click(within(section).getByRole('link', { name: TR_ANCHOR }));
    await waitFor(() => expect(document.activeElement).toHaveAttribute('id', 'unit-anchor'));
    expect(document.activeElement).toHaveTextContent(TR_ANCHOR);
    expect(document.activeElement).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('status')).toHaveTextContent(trc.units.opened(TR_ANCHOR));
  });

  it('writes the place names of an Arabic hadith as Arabic text apart from the numbers', async () => {
    signedIn(fake);
    fake.get('/api/v1/units', ok(unitPage([])));
    fake.get(
      '/api/v1/units/{anchor}',
      ok(
        arabicHadith({
          hadis: hadithInfo({
            konum: { kitap_no: 3, kitap_adi: ARABIC_SAMPLE, bab_no: null, bab_adi: ARABIC_SAMPLE },
          }),
        }),
      ),
    );
    renderApp(fake, '/birimler?birim=h%3Adeneme%3A1');
    const place = await screen.findByTestId('hadith-place');
    const names = place.querySelectorAll('[lang="ar"]');
    expect(names).toHaveLength(2);
    for (const name of names) {
      expect(name).toHaveAttribute('dir', 'rtl');
      expect(name.textContent).toBe(ARABIC_SAMPLE);
    }
    expect(place).toHaveTextContent('No 3');
    expect(names[0]!.textContent).not.toContain('No');
    expect(place).not.toHaveTextContent(trc.common.notSet);
  });

  it('writes the place names of a translation with lang tr and does not name the technical table', async () => {
    signedIn(fake);
    fake.get('/api/v1/units', ok(unitPage([])));
    fake.get('/api/v1/units/{anchor}', ok(translation()));
    renderApp(fake, '/birimler?birim=ht%3Adeneme-tr%3Adeneme%3A1');
    const place = await screen.findByTestId('hadith-place');
    expect(within(place).getByText('Deneme kitabı')).toHaveAttribute('lang', 'tr');
    expect(within(place).getByText('Deneme bâbı')).toHaveAttribute('lang', 'tr');
    expect(trc.hadith.numbersCaption).not.toContain('hadith_number_map');
  });

  it('shows the translation as Turkish text and links back to the Arabic hadith', async () => {
    signedIn(fake);
    fake.get('/api/v1/units', ok(unitPage([])));
    fake.get('/api/v1/units/{anchor}', ok(translation()));
    renderApp(fake, '/birimler?birim=ht%3Adeneme-tr%3Adeneme%3A1');
    const text = await screen.findByTestId('unit-text');
    expect(text.querySelector('[lang="ar"]')).toBeNull();
    const turkish = within(text).getByText('Deneme paragrafı 1');
    expect(turkish).toHaveAttribute('lang', 'tr');
    expect(turkish).toHaveAttribute('dir', 'ltr');
    const section = await screen.findByTestId('hadith-section');
    expect(
      within(section).getByRole('heading', { name: trc.hadith.arabicOfTranslation }),
    ).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: AR_ANCHOR })).toBeInTheDocument();
  });

  it('says so when a hadith has no counterpart, no place and no numbers', async () => {
    signedIn(fake);
    fake.get('/api/v1/units', ok(unitPage([])));
    fake.get(
      '/api/v1/units/{anchor}',
      ok(arabicHadith({ hadis: { konum: null, numaralar: [], karsiliklar: [] } })),
    );
    renderApp(fake, '/birimler?birim=h%3Adeneme%3A1');
    const section = await screen.findByTestId('hadith-section');
    expect(within(section).getByTestId('hadith-no-counterpart')).toHaveTextContent(
      trc.hadith.noTranslation,
    );
    expect(within(section).getByText(trc.hadith.placeNone)).toBeInTheDocument();
    expect(within(section).getByText(trc.hadith.numbersNone)).toBeInTheDocument();
    expect(within(section).queryByRole('link')).toBeNull();
  });

  it('draws no hadith section for a unit without hadith data', async () => {
    signedIn(fake);
    fake.get('/api/v1/units', ok(unitPage([])));
    fake.get('/api/v1/units/{anchor}', ok(unitDetail()));
    renderApp(fake, '/birimler?birim=rn%3Adeneme%3Ap1');
    await screen.findByTestId('unit-text');
    expect(screen.queryByTestId('hadith-section')).toBeNull();
  });

  it('gives the correction field of an editable translation lang and dir', async () => {
    signedIn(fake);
    fake.get('/api/v1/units', ok(unitPage([])));
    fake.get('/api/v1/units/{anchor}', ok(translation()));
    const { user } = renderApp(fake, '/birimler?birim=ht%3Adeneme-tr%3Adeneme%3A1');
    await user.click(await screen.findByRole('button', { name: trc.units.correct }));
    const field = await screen.findByRole('textbox', { name: trc.units.correctionText });
    expect(field).toHaveAttribute('lang', 'tr');
    expect(field).toHaveAttribute('dir', 'ltr');
  });

  it('gives the correction field of an editable Arabic hadith lang ar and dir rtl', async () => {
    signedIn(fake);
    fake.get('/api/v1/units', ok(unitPage([])));
    fake.get('/api/v1/units/{anchor}', ok(arabicHadith({ metin_degismez: false })));
    const { user } = renderApp(fake, '/birimler?birim=h%3Adeneme%3A1');
    await user.click(await screen.findByRole('button', { name: trc.units.correct }));
    const field = await screen.findByRole('textbox', { name: trc.units.correctionText });
    expect(field).toHaveAttribute('lang', 'ar');
    expect(field).toHaveAttribute('dir', 'rtl');
    expect(field).toHaveClass('font-quran');
  });

  it('gives no Quran font to the correction field of a translation', async () => {
    signedIn(fake);
    fake.get('/api/v1/units', ok(unitPage([])));
    fake.get('/api/v1/units/{anchor}', ok(translation()));
    const { user } = renderApp(fake, '/birimler?birim=ht%3Adeneme-tr%3Adeneme%3A1');
    await user.click(await screen.findByRole('button', { name: trc.units.correct }));
    expect(await screen.findByRole('textbox', { name: trc.units.correctionText })).not.toHaveClass(
      'font-quran',
    );
  });
});

describe('kuyruk/ocr: hadith text reviews', () => {
  const fake = useFakeApi();

  function setup(unit: Unit, anchor: string) {
    ocrHandlers(fake, {
      unit: () => unit,
      detail: (id) => ocrDetail(id, { hedef_anahtar: anchor }),
    });
    fake.get('/api/v1/reviews', ok(page([ocrItem(1, { hedef_anahtar: anchor })])));
    fake.get('/api/v1/auth/me', ok(session(['editor'])));
    fake.post('/api/v1/reviews/{id}/decision', () => ok({ ...DECIDED, id: 1 }));
    return renderInRouter(fake, <QueueOcr />, '/?kayit=1');
  }
  const decisions = () => fake.callsTo('post', '/api/v1/reviews/{id}/decision');

  it('shows no Tanzil section and never asks for an ayah', async () => {
    setup(arabicHadith(), AR_ANCHOR);
    await screen.findByTestId('ocr-correct');
    expect(screen.queryByTestId('ocr-ayah')).toBeNull();
    expect(screen.queryByText(trOcr.ayah.heading)).toBeNull();
    const asked = fake.callsTo('get', '/api/v1/units/{anchor}').map((call) => call.params.anchor);
    expect(asked.some((anchor) => anchor?.startsWith('q:'))).toBe(false);
  });

  it('draws the Arabic hadith text right to left and closes the edit field of a locked source', async () => {
    const { user } = setup(arabicHadith(), AR_ANCHOR);
    const section = await screen.findByTestId('ocr-unit-text');
    const arabic = section.querySelector('[lang="ar"]');
    expect(arabic).toHaveAttribute('dir', 'rtl');
    expect(arabic?.textContent).toBe(ARABIC_SAMPLE);
    await waitFor(() =>
      expect(screen.getByTestId('ocr-correct')).toHaveTextContent(trOcr.correct.locked),
    );
    await user.click(await screen.findByRole('radio', { name: tr.review.approve }));
    expect(screen.queryByLabelText(tr.review.editedText)).toBeNull();
  });

  it('tells in the decision form that a locked source gets a status approval only', async () => {
    setup(arabicHadith(), AR_ANCHOR);
    const hint = await screen.findByTestId('status-only-hint');
    expect(hint).toHaveTextContent(tr.review.statusOnlyHint);
    const approve = screen.getByRole('radio', { name: tr.review.approve });
    expect(approve).toHaveAttribute('aria-describedby', hint.id);
  });

  it('gives no status-only hint for an editable translation', async () => {
    setup(translation(), TR_ANCHOR);
    await screen.findByTestId('ocr-correct');
    await screen.findByRole('radio', { name: tr.review.approve });
    expect(screen.queryByTestId('status-only-hint')).toBeNull();
  });

  it('keeps the status approval open for a locked source and sends no edited text', async () => {
    const { user } = setup(arabicHadith(), AR_ANCHOR);
    const approve = await screen.findByRole('radio', { name: tr.review.approve });
    await waitFor(() => expect(approve).not.toHaveAttribute('aria-disabled', 'true'));
    await user.click(approve);
    fireEvent.change(screen.getByLabelText(tr.review.reason), {
      target: { value: 'Durum onayı' },
    });
    await user.click(screen.getByRole('button', { name: tr.review.submit }));
    await waitFor(() => expect(decisions()).toHaveLength(1));
    expect(decisions()[0]!.json).toEqual({
      karar: 'onaylandi',
      duzenlenen: null,
      gerekce: 'Durum onayı',
    });
  });

  it('gives the edit field of an editable Arabic hadith lang ar and dir rtl', async () => {
    const { user } = setup(arabicHadith({ metin_degismez: false }), AR_ANCHOR);
    await user.click(await screen.findByRole('radio', { name: tr.review.approve }));
    const edit = await screen.findByLabelText(tr.review.editedText);
    expect(edit).toHaveAttribute('lang', 'ar');
    expect(edit).toHaveAttribute('dir', 'rtl');
    expect(edit).toHaveClass('font-quran');
  });

  it('gives the edit field of an editable translation lang tr and dir ltr', async () => {
    const { user } = setup(translation(), TR_ANCHOR);
    await user.click(await screen.findByRole('radio', { name: tr.review.approve }));
    const edit = await screen.findByLabelText(tr.review.editedText);
    expect(edit).toHaveAttribute('lang', 'tr');
    expect(edit).toHaveAttribute('dir', 'ltr');
    expect(screen.queryByTestId('ocr-ayah')).toBeNull();
  });

  it('draws the review difference of an Arabic hadith right to left', async () => {
    ocrHandlers(fake, {
      unit: () => arabicHadith({ metin_degismez: false }),
      detail: (id) =>
        ocrDetail(id, {
          hedef_anahtar: AR_ANCHOR,
          onceki: { metin: ARABIC_SAMPLE, content_hash: 'hash-0' },
          onerilen: { metin: `${ARABIC_SAMPLE} ${ARABIC_SAMPLE}`, content_hash: 'hash-1' },
        }),
    });
    fake.get('/api/v1/reviews', ok(page([ocrItem(1, { hedef_anahtar: AR_ANCHOR })])));
    fake.get('/api/v1/auth/me', ok(session(['editor'])));
    renderInRouter(fake, <QueueOcr />, '/?kayit=1');
    // The language follows the unit, which loads after the review: wait for it.
    await waitFor(() => expect(screen.getByTestId('text-diff')).toHaveAttribute('lang', 'ar'));
    expect(screen.getByTestId('text-diff')).toHaveAttribute('dir', 'rtl');
  });

  it('writes no lang on the review difference while the unit language is unknown', async () => {
    ocrHandlers(fake, {
      unit: () => unitDetail({ anchor: 'rn:deneme:p1', kind: 'risale', kaynak_tur: 'risale' }),
      detail: (id) => ocrDetail(id, { hedef_anahtar: 'rn:deneme:p1' }),
    });
    fake.get('/api/v1/reviews', ok(page([ocrItem(1, { hedef_anahtar: 'rn:deneme:p1' })])));
    fake.get('/api/v1/auth/me', ok(session(['editor'])));
    renderInRouter(fake, <QueueOcr />, '/?kayit=1');
    const diff = await screen.findByTestId('text-diff');
    await screen.findByTestId('ocr-correct');
    expect(diff).not.toHaveAttribute('lang');
  });
});
