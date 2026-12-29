// The Turkish words of the panel (Bağlantı modeli 10): the readable address of a target, the reason chips, the label of
// confidence and the short line of morphology. No content text is written here.
import { tryParse } from '@mutalaa/anchors';
import type { LinkClass, LinkReason } from '@mutalaa/reader-core';

import { MEAL_IDS } from '@/features/settings';
import { t, type MessageKey } from '@/lib/i18n';

/** The name of a surah, or its number while the content has none (İ-23). */
export type SurahName = (sure: number) => string;

/** "Bakara 255", "Bakara 255, 3. kelime", "Elmalılı meali › Bakara 255". */
export function readableAddress(anchor: string, surahName: SurahName): string {
  const ref = tryParse(anchor)?.anchor;
  switch (ref?.t) {
    case 'q': {
      const ad = t('okuyucu.tekAyet', { ad: surahName(ref.sure), ayet: ref.ayet });
      if (ref.ilk === undefined) return ad;
      return ref.son === undefined
        ? t('secim.kelime', { ad, kelime: ref.ilk })
        : t('secim.kelimeler', { ad, ilk: ref.ilk, son: ref.son });
    }
    case 'qa':
      return t('okuyucu.ayetAraligi', { ad: surahName(ref.sure), ilk: ref.ilk, son: ref.son });
    case 'meal': {
      const adres = t('okuyucu.tekAyet', { ad: surahName(ref.sure), ayet: ref.ayet });
      const meal = MEAL_IDS.find((id) => id === ref.meal);
      return meal === undefined ? adres : t('secim.mealAdresi', { meal: t(`meal.${meal}`), adres });
    }
    case 'tf': {
      const adres = t('okuyucu.ayetAraligi', {
        ad: surahName(ref.sure),
        ilk: ref.ilk,
        son: ref.son,
      });
      return t('adres.tefsir', { adres });
    }
    default:
      // Hadith, Risale and books come with their readers (A31), with their titles.
      return anchor;
  }
}

const SUBTYPES: Readonly<Record<string, MessageKey>> = {
  alim: 'baglanti.gerekce.benzerAlim',
  sozluksel: 'baglanti.gerekce.benzerSozluksel',
  mutesabih: 'baglanti.gerekce.mutesabih',
};

export interface Names {
  readonly roots: ReadonlyMap<number, string>;
  readonly lemmas: ReadonlyMap<number, string>;
}

export function reasonText(reason: LinkReason, names: Names): string {
  switch (reason.type) {
    case 'kok': {
      const harfler = reason.rootId === null ? undefined : names.roots.get(reason.rootId);
      return harfler === undefined
        ? t('baglanti.gerekce.kokAdsiz')
        : t('baglanti.gerekce.kok', { harfler });
    }
    case 'lemma': {
      const kelime = reason.lemmaId === null ? undefined : names.lemmas.get(reason.lemmaId);
      return kelime === undefined
        ? t('baglanti.gerekce.lemmaAdsiz')
        : t('baglanti.gerekce.lemma', { kelime });
    }
    case 'benzer_ayet':
      return t(SUBTYPES[reason.subtype ?? ''] ?? 'baglanti.gerekce.benzer');
    case 'yapisal':
      return t('baglanti.gerekce.meal');
    default:
      return t(`baglanti.gerekce.${reason.type}`);
  }
}

export const confidenceText = (cls: LinkClass): string => t(`baglanti.guven.${cls}`);

/** Parts of speech of the morphology data (QAC tags); every other tag is a particle. */
const PARTS: Readonly<Record<string, MessageKey>> = {
  N: 'kelime.tur.isim',
  PN: 'kelime.tur.ozelIsim',
  ADJ: 'kelime.tur.sifat',
  V: 'kelime.tur.fiil',
  PRON: 'kelime.tur.zamir',
  DEM: 'kelime.tur.isaret',
  REL: 'kelime.tur.ilgi',
  T: 'kelime.tur.zaman',
  LOC: 'kelime.tur.yer',
  IMPN: 'kelime.tur.isimFiil',
  INL: 'kelime.tur.mukattaa',
};

const FEATURES: Readonly<Record<string, MessageKey>> = {
  PERF: 'kelime.bicim.mazi',
  IMPF: 'kelime.bicim.muzari',
  IMPV: 'kelime.bicim.emir',
  PASS: 'kelime.bicim.mechul',
  NOM: 'kelime.bicim.merfu',
  ACC: 'kelime.bicim.mansub',
  GEN: 'kelime.bicim.mecrur',
};

/** The features of the stem; none when the value cannot be read. */
function stemOf(features: string | null): readonly string[] {
  if (features === null) return [];
  try {
    const value = JSON.parse(features) as { govde?: unknown } | null;
    return Array.isArray(value?.govde)
      ? value.govde.filter((tag): tag is string => typeof tag === 'string')
      : [];
  } catch {
    return [];
  }
}

/** "fiil · mâzi", "isim · mecrûr"; null without a part of speech. */
export function morphologyText(pos: string | null, features: string | null): string | null {
  if (pos === null) return null;
  const parts = [t(PARTS[pos] ?? 'kelime.tur.edat')];
  for (const tag of stemOf(features)) {
    const key = FEATURES[tag];
    if (key !== undefined) parts.push(t(key));
  }
  return parts.join(' · ');
}
