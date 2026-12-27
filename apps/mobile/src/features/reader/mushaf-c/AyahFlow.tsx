// One paragraph of a page (A24.3; Mobil mimari 7.3): one Text with a span for each ayah and, inside it, for each word.
// Spaces and signs stay plain strings between them, so the drawn text is the join of the parts and nothing else.
//
// With a screen reader there are no word spans: it would stop at every word. Neither on a page that has not rested yet
// (useWordNodes): there the strings of an ayah are joined into one, since each string is a piece of its own for Android.
// The ayah spans stay.
import type { FlowPart } from '@mutalaa/reader-core';
import { createContext, useContext, type ReactNode } from 'react';
import { Text } from 'react-native';

import { useScreenReader } from '@/lib/screen-reader';
import { useThemeTokens } from '@/lib/theme';

import { AyahMarker } from './AyahMarker';
import { QuranText, type QuranTextProps } from './QuranText';

export interface AyahHighlight {
  /** Anchor of the ayah that is being read or listened to. */
  activeAyah?: string;
  /** Anchor of the word of that moment. */
  activeWord?: string;
  /** A short press on a word; the word card comes with A25. */
  onWordPress?: (anchor: string) => void;
}

interface AyahFlowProps
  extends AyahHighlight, Pick<QuranTextProps, 'testID' | 'onLayout' | 'onTextLayout'> {
  parts: readonly FlowPart[];
}

/** A long press on a word must open nothing (K-57 item 9). */
const ignore = () => {};

/** Whether the words are spans of their own. Outside the pager they are. */
export const WordSpans = createContext(true);

/** Joins the strings that stand side by side; nothing is added, dropped or changed. */
function joined(nodes: readonly ReactNode[]): ReactNode[] {
  const out: ReactNode[] = [];
  for (const node of nodes) {
    const last = out.at(-1);
    if (typeof node === 'string' && typeof last === 'string') out[out.length - 1] = last + node;
    else out.push(node);
  }
  return out;
}

/** The parts of each ayah; an ayah is one run of parts. */
function byAyah(parts: readonly FlowPart[]): { anchor: string; parts: FlowPart[] }[] {
  const ayahs: { anchor: string; parts: FlowPart[] }[] = [];
  for (const part of parts) {
    const last = ayahs.at(-1);
    if (last?.anchor === part.ayah) last.parts.push(part);
    else ayahs.push({ anchor: part.ayah, parts: [part] });
  }
  return ayahs;
}

export function AyahFlow({ parts, activeAyah, activeWord, onWordPress, ...box }: AyahFlowProps) {
  const tokens = useThemeTokens();
  const screenReader = useScreenReader();
  const spans = useContext(WordSpans);

  const draw = (part: FlowPart) => {
    if (part.kind === 'sus') {
      return part.role === 'ayet-sonu' ? (
        <AyahMarker
          key="son"
          testID={`ayet-sonu-${part.ayah}`}
          ayet={part.ayet}
          active={part.ayah === activeAyah}
          secde={part.secde}
        />
      ) : (
        part.text
      );
    }
    const { word, text } = part;
    if (word === null || screenReader || !spans) return text;
    return (
      <Text
        key={word}
        testID={`kelime-${word}`}
        accessibilityRole="text"
        onPress={onWordPress && (() => onWordPress(word))}
        onLongPress={ignore}
        // The line under the word says it without the colour.
        style={
          word === activeWord
            ? { backgroundColor: tokens.sesAyet, textDecorationLine: 'underline' }
            : undefined
        }
      >
        {text}
      </Text>
    );
  };

  return (
    <QuranText {...box}>
      {byAyah(parts).map(({ anchor, parts: own }) => {
        const ayah = (
          <Text key={anchor} testID={`ayet-${anchor}`}>
            {joined(own.map(draw))}
          </Text>
        );
        if (anchor !== activeAyah) return ayah;
        return (
          <Text
            key={`etkin-${anchor}`}
            testID={`etkin-ayet-${anchor}`}
            style={{ backgroundColor: tokens.sesAyet }}
          >
            {ayah}
          </Text>
        );
      })}
    </QuranText>
  );
}
