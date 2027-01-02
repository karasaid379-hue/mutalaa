// A row of Mushaf A that is not an ayah row: the name of a surah in a thin frame, or its besmele (K-59 item 7). Like
// MushafRow it is hidden from a screen reader by the page.
import type { DrawnHeadLine, PageSize } from '@mutalaa/reader-core';
import { StyleSheet, Text, View } from 'react-native';

import { t } from '@/lib/i18n';
import { useThemeTokens } from '@/lib/theme';
import { ThemedText } from '@/lib/ui';

/** Text in the font of Mushaf A outside an ayah row. */
export function DrawnText({
  text,
  fontFamily,
  fontSize,
  lineHeight,
  onLayout,
}: {
  text: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  onLayout?: () => void;
}) {
  const { metin: color } = useThemeTokens();
  return (
    <Text
      selectable={false}
      allowFontScaling={false}
      style={[styles.text, { color, fontFamily, fontSize, lineHeight }]}
      onLayout={onLayout}
    >
      {text}
    </Text>
  );
}

export function HeadRow({
  line,
  size,
  fontFamily,
  onLayout,
}: {
  line: DrawnHeadLine;
  size: PageSize;
  fontFamily: string;
  onLayout?: () => void;
}) {
  const tokens = useThemeTokens();
  const { column, rowHeight, fontSize } = size;
  const framed = line.kind === 'sure_adi';
  return (
    <View
      testID={`${framed ? 'sure-basi' : 'besmele'}-${line.sure}`}
      style={[
        styles.head,
        { width: column, height: rowHeight },
        framed && { borderWidth: StyleSheet.hairlineWidth, borderColor: tokens.cizgiGuclu },
      ]}
    >
      {line.text === null ? (
        <ThemedText rol="etiket" onLayout={onLayout}>
          {t('okuyucu.sureSayisal', { no: line.sure })}
        </ThemedText>
      ) : (
        <DrawnText
          text={line.text}
          fontFamily={fontFamily}
          fontSize={fontSize}
          lineHeight={rowHeight}
          onLayout={onLayout}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  text: { writingDirection: 'rtl', overflow: 'visible' },
});
