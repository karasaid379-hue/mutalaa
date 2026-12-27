// The text box of Mod C (A24.3; K-57 item 9). Everything that decides about the clipping of Android 15 and later is
// written out here, as it was proven on the phone (İ-33): not selectable, `overflow: 'visible'`, room at both sides
// and below. The text follows the system font size.
import { typography } from '@mutalaa/ui-tokens/tokens';
import { View, type TextProps, type ViewProps } from 'react-native';

import { useSettings } from '@/features/settings';
import { textStyle, ThemedText, useFontScale } from '@/lib/ui';

const ROLE = 'okuma-ar-kuran';

/** Amiri Quran (K-57 item 10). */
export const QURAN_FONT = textStyle(ROLE).fontFamily;

/** Room around the text, as a factor of the drawn font size (K-57 item 9: at least a tenth at the sides). */
const ROOM = 0.1;

/** The look and the settings of the text are fixed here; a caller cannot undo them. */
export interface QuranTextProps extends Pick<TextProps, 'children' | 'testID' | 'onTextLayout'> {
  center?: boolean;
  /** Of the box around the text, which starts where the text starts: it has no room above it. */
  onLayout?: ViewProps['onLayout'];
}

export function QuranText({ center = false, testID, onLayout, ...props }: QuranTextProps) {
  const arabicScale = useSettings((state) => state.arabicScale);
  const fontScale = useFontScale();
  const fontSize = textStyle(ROLE).fontSize * arabicScale;
  const lineHeight = Math.round(fontSize * typography[ROLE].lineRatio);
  // Padding does not follow the system font size by itself.
  const room = Math.ceil(fontSize * fontScale * ROOM);

  return (
    <View
      testID={testID === undefined ? undefined : `${testID}-kap`}
      onLayout={onLayout}
      // Below as well: a tail that reaches under the last line is cut by a parent that hides its overflow.
      style={{ paddingHorizontal: room, paddingBottom: room, overflow: 'visible' }}
    >
      <ThemedText
        {...props}
        testID={testID}
        rol={ROLE}
        selectable={false}
        accessibilityLanguage="ar"
        style={{
          fontSize,
          lineHeight,
          writingDirection: 'rtl',
          textAlign: center ? 'center' : 'justify',
          overflow: 'visible',
        }}
      />
    </View>
  );
}
