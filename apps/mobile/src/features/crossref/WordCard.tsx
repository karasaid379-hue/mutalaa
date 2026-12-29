// The word card (K-58 item 5; Okuma deneyimi 7). It depends on no optional pack: without `kelime-kok` the word, its
// place and the actions work, and the root, the lemma and the meaning are left out.
import { bindSigns } from '@mutalaa/reader-core';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { PackRef } from '@/db/paths';
import { t, type MessageKey } from '@/lib/i18n';
import { useAnnounced } from '@/lib/screen-reader';
import { Button, Skeleton, ThemedText, UnverifiedBadge } from '@/lib/ui';

import type { ArabicBox } from './arabic';
import { logTime, useSlow, useWordCard, type CardData } from './data';
import { morphologyText, type SurahName } from './labels';
import type { PanelQuery } from './types';

export interface WordCardProps {
  anchor: string;
  pack: PackRef | null;
  surahName: SurahName;
  arabic: ArabicBox;
  openedAt: number;
  /** "Kökü incele" and "Bu kelime nerede geçiyor?": the panel. */
  onExplore: (query: PanelQuery) => void;
  onTafsir: (sure: number, ayet: number) => void;
  /** Copies the word with its address; rejects when the clipboard does not take it. */
  onCopy: (anchor: string) => Promise<void>;
}

function Facts({ info }: { info: NonNullable<CardData['info']> }) {
  const { meaning, root, lemma } = info;
  const morphology = morphologyText(info.pos, info.features);
  return (
    <View className="gap-2">
      {meaning === null ? null : meaning.state === 'var' ? (
        <View className="gap-1">
          <ThemedText testID="kelime-karti-anlam">{meaning.text}</ThemedText>
          {meaning.approved ? null : <UnverifiedBadge testID="kelime-karti-rozet" />}
        </View>
      ) : (
        <ThemedText testID="kelime-karti-anlam" ton="metinIkincil">
          {t('kelime.onayBekliyor')}
        </ThemedText>
      )}
      {root === null ? null : (
        <View testID="kelime-karti-kok">
          <ThemedText rol="etiket" ton="metinIkincil">
            {t('kelime.kok')}
          </ThemedText>
          <ThemedText
            rol="okuma-ar-metin-ici"
            accessibilityLanguage="ar"
            style={{ writingDirection: 'rtl' }}
          >
            {root.letters}
          </ThemedText>
          <ThemedText rol="aciklama">
            {t('kelime.kokSayisi', { sayi: root.occurrences })}
          </ThemedText>
        </View>
      )}
      {lemma === null && morphology === null ? null : (
        <View testID="kelime-karti-lemma">
          {lemma === null ? null : (
            <>
              <ThemedText rol="etiket" ton="metinIkincil">
                {t('kelime.lemma')}
              </ThemedText>
              <ThemedText
                rol="okuma-ar-metin-ici"
                accessibilityLanguage="ar"
                style={{ writingDirection: 'rtl' }}
              >
                {lemma.text}
              </ThemedText>
            </>
          )}
          {morphology === null ? null : <ThemedText rol="aciklama">{morphology}</ThemedText>}
        </View>
      )}
    </View>
  );
}

export function WordCard({
  anchor,
  pack,
  surahName,
  arabic: Arabic,
  openedAt,
  onExplore,
  onTafsir,
  onCopy,
}: WordCardProps) {
  const card = useWordCard(anchor, pack);
  const slow = useSlow(card.isPending);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const data = card.data;
  const root = data?.info?.root ?? null;

  useAnnounced(notice !== null ? t(notice) : card.isError ? t('kelime.gosterilemedi') : null);

  const ready = data !== undefined;
  useEffect(() => {
    if (ready) logTime('kelime karti gorunumu', openedAt);
  }, [openedAt, ready]);

  const copy = async () => {
    try {
      await onCopy(anchor);
      setNotice('secim.kopyalandi');
    } catch {
      setNotice('secim.kopyalanamadi');
    }
  };

  return (
    <View testID="kelime-karti" className="gap-3">
      {card.isPending && slow ? (
        <View
          testID="kelime-karti-iskelet"
          accessible
          accessibilityLabel={t('genel.hazirlaniyor')}
          className="gap-2"
        >
          <Skeleton height={56} />
          <Skeleton height={24} />
        </View>
      ) : null}
      {card.isError ? (
        <ThemedText testID="kelime-karti-hata" accessibilityRole="alert">
          {t('kelime.gosterilemedi')}
        </ThemedText>
      ) : null}
      {data === undefined ? null : (
        <>
          <Arabic center testID="kelime-karti-arapca">
            {bindSigns(data.text)}
          </Arabic>
          <ThemedText testID="kelime-karti-konum" rol="aciklama">
            {t('kelime.konum', {
              ad: t('okuyucu.tekAyet', { ad: surahName(data.sure), ayet: data.ayet }),
              kelime: data.word,
            })}
          </ThemedText>
          {data.info === null ? null : <Facts info={data.info} />}
          {notice === null ? null : (
            <ThemedText testID="kelime-karti-bildirim" rol="aciklama" accessibilityRole="alert">
              {t(notice)}
            </ThemedText>
          )}
          <View className="flex-row flex-wrap gap-2">
            {root === null ? null : (
              <Button
                testID="kelime-kok-incele"
                label={t('kelime.kokuIncele')}
                onPress={() =>
                  onExplore({ kind: 'root', anchor, rootId: root.id, letters: root.letters })
                }
              />
            )}
            <Button
              testID="kelime-nerede"
              label={t('kelime.neredeGeciyor')}
              onPress={() => onExplore({ kind: 'word', anchor })}
            />
            <Button
              testID="kelime-tefsir"
              label={t('kelime.ayetTefsiri')}
              onPress={() => onTafsir(data.sure, data.ayet)}
            />
            <Button
              testID="kelime-kopyala"
              label={t('secim.kopyala')}
              onPress={() => void copy()}
            />
          </View>
        </>
      )}
    </View>
  );
}
