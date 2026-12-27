// The cells of the drawing matrix (A24.0). Everything that may decide about the clipping is written out: `selectable`,
// `overflow`, the alignment and the room at the sides (K-57 item 9).
import { useState } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';

import { useThemeTokens } from '@/lib/theme';
import { ThemedText } from '@/lib/ui';

import {
  quranSize,
  reportLines,
  type Cell,
  type LineReport,
  type Sample,
  type Samples,
  type Scale,
} from '../draw-test';
import { texts } from '../texts';

const t = texts.cizim;

function reportText(report: LineReport | null): string {
  if (report === null) return t.olculmedi;
  const count = t.satir.replace('{n}', String(report.starts.length));
  const same = report.same ? t.metinAyni : t.metinFarkli;
  return `${count}; ${t.satirBasi}: ${report.starts.join(', ')}; ${same}`;
}

/** Quran text of one size in a box whose right edge is marked. The system font scale is left out: 200 % is 200 %. */
function EdgeBox({
  testID,
  text,
  font,
  scale,
  align,
  overflow,
  onLines,
}: {
  testID: string;
  text: string;
  font: string;
  scale: Scale;
  align: TextStyle['textAlign'];
  overflow: 'visible' | 'hidden';
  onLines?: (lines: readonly { text: string }[]) => void;
}) {
  const tokens = useThemeTokens();
  const { fontSize, lineHeight, sideRoom } = quranSize(scale);
  return (
    <View testID={`${testID}-kap`} style={{ paddingHorizontal: sideRoom }}>
      {/* Under the text and outside its box, so that it hides nothing. */}
      <View
        testID={`${testID}-kenar`}
        style={[
          styles.edge,
          { right: sideRoom - StyleSheet.hairlineWidth, backgroundColor: tokens.isaret },
        ]}
      />
      <ThemedText
        rol="okuma-ar-kuran"
        testID={testID}
        selectable={false}
        allowFontScaling={false}
        accessibilityLanguage="ar"
        onTextLayout={onLines ? (event) => onLines(event.nativeEvent.lines) : undefined}
        style={{
          fontFamily: font,
          fontSize,
          lineHeight,
          writingDirection: 'rtl',
          textAlign: align,
          overflow,
        }}
      >
        {text}
      </ThemedText>
    </View>
  );
}

function CellBox({ cell, text }: { cell: Cell; text: string }) {
  const [report, setReport] = useState<LineReport | null>(null);
  return (
    <View className="flex-1">
      <ThemedText rol="etiket">{t.tasma[cell.overflow]}</ThemedText>
      <EdgeBox
        testID={`kutu-${cell.id}`}
        text={text}
        font={cell.font}
        scale={cell.scale}
        align={cell.align}
        overflow={cell.overflow}
        onLines={(lines) => setReport(reportLines(text, lines))}
      />
      <ThemedText rol="etiket" ton="metinIkincil" testID={`satir-${cell.id}`}>
        {reportText(report)}
      </ThemedText>
    </View>
  );
}

function caption(cell: Cell, sample: Sample | null): string {
  const source = sample === null ? null : (sample.source ?? t.sentetik);
  return [cell.font, t.ornek[cell.sample], t.hizalama[cell.align], source]
    .filter((part) => part !== null)
    .join(' · ');
}

/** Cells of one word and one alignment, and below them the same word in the middle of a line. */
export function CellGroup({ cells, samples }: { cells: readonly Cell[]; samples: Samples }) {
  const [first] = cells;
  if (first === undefined) return null;
  const sample = samples[first.sample];
  return (
    <View testID={`grup-${first.id}`} className="pb-2">
      <ThemedText rol="etiket">{caption(first, sample)}</ThemedText>
      {sample === null ? (
        <ThemedText>{t.ornekYok}</ThemedText>
      ) : (
        <>
          <View className="flex-row gap-2">
            {cells.map((cell) => (
              <CellBox key={cell.id} cell={cell} text={sample.lineStart} />
            ))}
          </View>
          <ThemedText rol="etiket">{t.satirOrtasi}</ThemedText>
          <EdgeBox
            testID={`orta-${first.id}`}
            text={sample.midLine}
            font={first.font}
            scale={first.scale}
            align="right"
            overflow="visible"
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth },
});
