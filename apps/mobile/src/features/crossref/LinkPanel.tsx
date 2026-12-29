// The panel of links (K-58 items 5 and 6; Bağlantı modeli 10): the groups in their fixed order, three rows of each at
// first and twenty more for each further tap, the folded rows counted apart, and the lemma filter of a root.
import {
  FIRST_ROWS,
  linkSections,
  MORE_ROWS,
  selectionParts,
  type LinkGroup,
  type LinkOrder,
  type LinkResult as Result,
  type LinkSection,
} from '@mutalaa/reader-core';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { PackRef } from '@/db/paths';
import { t } from '@/lib/i18n';
import { useAnnounced } from '@/lib/screen-reader';
import { Button, Skeleton, ThemedText, withArabic } from '@/lib/ui';

import type { ArabicBox } from './arabic';
import { logTime, useLinks, useRowTexts, useSlow } from './data';
import { readableAddress, type Names, type SurahName } from './labels';
import { LinkResult } from './LinkResult';
import type { JumpTarget, PanelQuery } from './types';

/** "Bakara 255, 3. kelime", with the root or the lemma of the step. */
function summaryOf(query: PanelQuery, surahName: SurahName): string {
  if (query.kind === 'selection') {
    const parts = selectionParts(query.selection);
    const [first] = parts;
    const last = parts.at(-1);
    if (first === undefined || last === undefined) return '';
    const name = (part: typeof first) =>
      t('okuyucu.tekAyet', { ad: surahName(part.sure), ayet: part.ayet });
    if (first !== last) return `${name(first)} – ${name(last)}`;
    const { words } = first;
    if (words === null) return name(first);
    const params = { ad: name(first) };
    return words.first === words.last
      ? t('secim.kelime', { ...params, kelime: words.first })
      : t('secim.kelimeler', { ...params, ilk: words.first, son: words.last });
  }
  const address = readableAddress(query.anchor, surahName);
  if (query.kind === 'root') {
    return `${t('baglanti.kokOzeti', { harfler: query.letters })} · ${address}`;
  }
  return query.kind === 'lemma' ? `${query.text} · ${address}` : address;
}

/** Before the label of the chosen lemma. */
const CHOSEN = '\u2713 ';

/** How many rows of a group are shown: the open ones and the folded ones. */
interface Shown {
  readonly open: number;
  readonly folded: number;
}

const START: Shown = { open: FIRST_ROWS, folded: 0 };

export interface LinkPanelProps {
  query: PanelQuery;
  pack: PackRef | null;
  /** The translation that the reader shows; its rows are the only meal rows. */
  meal: string | null;
  /** No meal is on the screen: a meal row opens its whole text in place instead of jumping. */
  mealInPlace: boolean;
  surahName: SurahName;
  arabic: ArabicBox;
  /** When the sheet was asked for, for the developer log. */
  openedAt: number;
  /** Left out for the first step. */
  onBack?: () => void;
  /** Back to the card of the word; left out for a panel that was opened from a selection. */
  onCard?: () => void;
  onJump: (target: JumpTarget) => void;
  onGetPack: () => void;
}

export function LinkPanel({
  query,
  pack,
  meal,
  mealInPlace,
  surahName,
  arabic,
  openedAt,
  onBack,
  onCard,
  onJump,
  onGetPack,
}: LinkPanelProps) {
  const found = useLinks(query, pack, meal);
  const [order, setOrder] = useState<LinkOrder>('guven');
  const [lemma, setLemma] = useState<number | null>(null);
  const [shown, setShown] = useState<Partial<Record<LinkGroup, Shown>>>({});
  const slow = useSlow(found.isPending);

  const links = found.data?.links;
  const all: readonly Result[] = links?.results ?? [];
  const names: Names = { roots: links?.roots ?? new Map(), lemmas: links?.lemmas ?? new Map() };
  const lemmas =
    query.kind === 'root'
      ? [...new Set(all.flatMap((result) => result.lemmas))].filter((id) => names.lemmas.has(id))
      : [];
  const results = lemma === null ? all : all.filter((result) => result.lemmas.includes(lemma));
  const sections = linkSections(results, order);
  const countOf = (group: LinkGroup): Shown => shown[group] ?? START;
  const visibleOf = ({ group, open, folded }: LinkSection): readonly Result[] => [
    ...open.slice(0, countOf(group).open),
    ...folded.slice(0, countOf(group).folded),
  ];
  const texts = useRowTexts(sections.flatMap(visibleOf), found.data?.selected ?? '');
  useAnnounced(found.isError ? t('baglanti.okunamadi') : null);

  const ready = found.data !== undefined;
  useEffect(() => {
    if (ready) logTime('baglanti gorunumu', openedAt);
  }, [openedAt, ready]);

  const more = (group: LinkGroup, part: keyof Shown) =>
    setShown((now) => {
      const before = now[group] ?? START;
      return { ...now, [group]: { ...before, [part]: before[part] + MORE_ROWS } };
    });

  return (
    <View testID="baglanti-paneli" className="gap-3">
      <View className="flex-row flex-wrap items-center gap-2">
        {onBack === undefined ? null : (
          <Button testID="baglanti-geri" label={t('baglanti.geri')} onPress={onBack} />
        )}
        {onCard === undefined ? null : (
          <Button testID="baglanti-karta" label={t('baglanti.karta')} onPress={onCard} />
        )}
        <ThemedText testID="baglanti-ozet" rol="aciklama" className="shrink grow">
          {withArabic(summaryOf(query, surahName))}
        </ThemedText>
      </View>
      {pack === null ? (
        <View testID="baglanti-paket-yok" className="gap-2 rounded-md border border-border p-3">
          <ThemedText>{t('baglanti.paketYok')}</ThemedText>
          <Button
            testID="baglanti-paket-indir"
            label={t('baglanti.indir')}
            spoken={t('baglanti.indirSesli')}
            onPress={onGetPack}
          />
        </View>
      ) : null}
      {found.isPending && slow ? (
        <View
          testID="baglanti-iskelet"
          accessible
          accessibilityLabel={t('genel.hazirlaniyor')}
          className="gap-2"
        >
          <Skeleton height={48} />
          <Skeleton height={48} />
          <Skeleton height={48} />
        </View>
      ) : null}
      {found.isError ? (
        <View testID="baglanti-hata" className="gap-2">
          <ThemedText accessibilityRole="alert">{t('baglanti.okunamadi')}</ThemedText>
          <Button
            testID="baglanti-yeniden-dene"
            label={t('hata.yenidenDene')}
            onPress={() => void found.refetch()}
          />
        </View>
      ) : null}
      {ready && sections.length === 0 ? (
        <ThemedText testID="baglanti-bos">{t('baglanti.bos')}</ThemedText>
      ) : null}
      {sections.length > 0 ? (
        <Button
          testID="baglanti-sira"
          variant="ghost"
          label={order === 'guven' ? t('baglanti.metinSirasi') : t('baglanti.guvenSirasi')}
          spoken={
            order === 'guven' ? t('baglanti.metinSirasiSesli') : t('baglanti.guvenSirasiSesli')
          }
          onPress={() => setOrder(order === 'guven' ? 'metin' : 'guven')}
        />
      ) : null}
      {lemmas.length > 1 ? (
        <View testID="baglanti-lemmalar" className="flex-row flex-wrap gap-2">
          {[null, ...lemmas].map((id) => (
            <Button
              key={id ?? 'tumu'}
              testID={`baglanti-lemma-${id ?? 'tumu'}`}
              variant={lemma === id ? 'secondary' : 'outline'}
              selected={lemma === id}
              // Not by colour alone: the chosen one has a mark.
              label={`${lemma === id ? CHOSEN : ''}${
                id === null ? t('baglanti.tumLemmalar') : names.lemmas.get(id)!
              }`}
              spoken={id === null ? t('baglanti.tumLemmalar') : names.lemmas.get(id)!}
              onPress={() => setLemma(id)}
            />
          ))}
        </View>
      ) : null}
      {sections.map((section) => {
        const { group, open, folded } = section;
        const count = countOf(group);
        const row = (result: Result) => (
          <LinkResult
            key={result.key}
            result={result}
            text={texts.data?.get(result.key)}
            names={names}
            surahName={surahName}
            arabic={arabic}
            // No meal is on the screen, or the reader of the target has not come yet (A31).
            inPlace={
              (mealInPlace && result.group === 'meal') ||
              (result.group !== 'kuran' && result.group !== 'meal')
            }
            onJump={onJump}
          />
        );
        return (
          <View key={group} testID={`baglanti-grup-${group}`} className="gap-1">
            <ThemedText rol="baslik" accessibilityRole="header">
              {t('baglanti.grupSayisi', {
                grup: t(`baglanti.grup.${group}`),
                sayi: open.length,
              })}
            </ThemedText>
            {open.slice(0, count.open).map(row)}
            {open.length > count.open ? (
              <Button
                testID={`baglanti-tumu-${group}`}
                label={t('baglanti.tumunuGoster', { sayi: open.length })}
                spoken={t('baglanti.tumunuSesli', {
                  grup: t(`baglanti.grup.${group}`),
                  sayi: open.length,
                })}
                onPress={() => more(group, 'open')}
              />
            ) : null}
            {folded.slice(0, count.folded).map(row)}
            {folded.length > count.folded ? (
              <Button
                testID={`baglanti-katli-${group}`}
                variant="ghost"
                label={t('baglanti.dahaFazla', { sayi: folded.length })}
                onPress={() => more(group, 'folded')}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
