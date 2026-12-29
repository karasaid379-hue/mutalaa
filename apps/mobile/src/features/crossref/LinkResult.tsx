// One row of the panel (K-58 item 6; Bağlantı modeli 10): the address, a short piece of the canonical text with the
// words that matched, the reasons and the confidence. A press opens the target; a long press, or the button under a cut
// text, shows the whole of it in place.
import { createOffsetMap } from '@mutalaa/anchors';
import { touchTarget } from '@mutalaa/ui-tokens/tokens';
import {
  bindSigns,
  SHOWN_REASONS,
  snippetOf,
  type LinkResult as Result,
  type RowText,
  type Snippet,
} from '@mutalaa/reader-core';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { t } from '@/lib/i18n';
import { useThemeTokens } from '@/lib/theme';
import { Button, ThemedText, UnverifiedBadge } from '@/lib/ui';

import type { ArabicBox } from './arabic';
import { ConfidenceBadge } from './ConfidenceBadge';
import { confidenceText, readableAddress, reasonText, type Names, type SurahName } from './labels';
import { ReasonChip } from './ReasonChip';
import type { JumpTarget } from './types';

/** Marks of a text that was cut at a word. */
const CUT_BEFORE = '\u2026 ';
const CUT_AFTER = ' \u2026';

/** The pieces of a text with the marked words underlined and tinted: not by colour alone. */
function Marked({ snippet }: { snippet: Snippet }) {
  const tokens = useThemeTokens();
  const map = createOffsetMap(snippet.text);
  const pieces: ReactNode[] = [];
  let done = 0;
  for (const mark of [...snippet.marks].sort((a, b) => a.start - b.start)) {
    if (mark.start < done) continue;
    if (mark.start > done) pieces.push(map.slice(done, mark.start));
    pieces.push(
      <Text
        key={mark.start}
        style={{ backgroundColor: tokens.secim, textDecorationLine: 'underline' }}
      >
        {map.slice(mark.start, mark.end)}
      </Text>,
    );
    done = mark.end;
  }
  pieces.push(map.slice(done, map.length));
  return (
    <>
      {snippet.before ? CUT_BEFORE : ''}
      {pieces}
      {snippet.after ? CUT_AFTER : ''}
    </>
  );
}

export interface LinkResultProps {
  result: Result;
  /** Left out while it is being read. */
  text: RowText | undefined;
  names: Names;
  surahName: SurahName;
  arabic: ArabicBox;
  /** A press opens the whole text in the row and does not jump (the meal in the mushaf form). */
  inPlace?: boolean;
  onJump: (target: JumpTarget) => void;
}

export function LinkResult({
  result,
  text,
  names,
  surahName,
  arabic: Arabic,
  inPlace = false,
  onJump,
}: LinkResultProps) {
  const [whole, setWhole] = useState(false);
  const address = readableAddress(result.key, surahName);
  const reasons = result.reasons.map((reason) => reasonText(reason, names));
  const short = text === undefined ? undefined : snippetOf(text.text, text.marks);
  const cut = short !== undefined && (short.before || short.after);
  const snippet: Snippet | undefined =
    whole && text !== undefined
      ? { text: text.text, marks: text.marks, before: false, after: false }
      : short;
  // Said with the badge and in the label of the row, so that it is not a matter of looking.
  const unverified = result.group !== 'kuran' && text?.approved === false;
  const toggle = () => setWhole((shown) => !shown);
  const testID = `baglanti-${result.key}`;

  return (
    <View className="gap-1 border-b border-border py-2">
      <Pressable
        testID={testID}
        // A row that neither jumps nor has more to show is no button.
        accessibilityRole={inPlace && !cut ? undefined : 'button'}
        accessibilityState={inPlace && cut ? { expanded: whole } : undefined}
        accessibilityLabel={[
          address,
          unverified ? t('rozet.dogrulanmamis') : '',
          ...reasons,
          confidenceText(result.cls),
          snippet?.text ?? '',
        ]
          .filter((part) => part !== '')
          .join('. ')}
        onPress={
          inPlace
            ? cut
              ? toggle
              : undefined
            : () => onJump({ anchor: result.open, reason: reasons[0] ?? address })
        }
        onLongPress={toggle}
        className="gap-1"
        style={{ minHeight: touchTarget }}
      >
        <View className="flex-row flex-wrap items-center gap-2">
          <ThemedText rol="alt-baslik">{address}</ThemedText>
          {unverified ? <UnverifiedBadge testID={`${testID}-rozet`} /> : null}
        </View>
        {snippet === undefined ? null : result.group === 'kuran' ? (
          <Arabic testID={`${testID}-metin`}>
            <Marked snippet={{ ...snippet, text: bindSigns(snippet.text) }} />
          </Arabic>
        ) : (
          <ThemedText testID={`${testID}-metin`}>
            <Marked snippet={snippet} />
          </ThemedText>
        )}
        <View className="flex-row flex-wrap items-center gap-2">
          {reasons.slice(0, SHOWN_REASONS).map((reason, i) => (
            <ReasonChip key={i} text={reason} />
          ))}
          {reasons.length > SHOWN_REASONS ? (
            <ReasonChip text={t('baglanti.ek', { sayi: reasons.length - SHOWN_REASONS })} />
          ) : null}
          <ConfidenceBadge cls={result.cls} />
        </View>
      </Pressable>
      {cut ? (
        <Button
          testID={`${testID}-onizle`}
          variant="ghost"
          label={whole ? t('baglanti.daralt') : t('baglanti.onizle')}
          spoken={whole ? t('baglanti.daralt') : t('baglanti.onizleSesli', { yer: address })}
          onPress={toggle}
        />
      ) : null}
    </View>
  );
}
