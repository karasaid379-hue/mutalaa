import { useTheme } from 'expo-router';
import { Text, type ColorValue } from 'react-native';

// expo-router draws a tab label at 10 sp on one line in a bar of 49 dp, so large text is cut off. This label
// replaces it (options.tabBarLabel) and the bar gets the height it needs.

/** The label follows the system font size up to this factor; five tabs share the width of a phone. */
export const TAB_LABEL_MAX_SCALE = 1.3;
const FONT_SIZE = 12;
const LINE_HEIGHT = 16;
/** Two lines: a long label wraps instead of being cut off. */
const LINES = 2;
/** Height of the bar of expo-router and the padding above and below one item, in dp. */
const LIBRARY_BAR_HEIGHT = 49;
const ITEM_PADDING = 5;

/** Height of the tab bar without the bottom inset. */
export function tabBarHeight(fontScale: number): number {
  const scale = Math.min(fontScale, TAB_LABEL_MAX_SCALE);
  return Math.max(LIBRARY_BAR_HEIGHT, Math.ceil(2 * ITEM_PADDING + LINES * LINE_HEIGHT * scale));
}

export function TabLabel({ text, color }: { text: string; color: ColorValue }) {
  const { fonts } = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={TAB_LABEL_MAX_SCALE}
      numberOfLines={LINES}
      style={[
        fonts.medium,
        { color, fontSize: FONT_SIZE, lineHeight: LINE_HEIGHT, textAlign: 'center' },
      ]}
    >
      {text}
    </Text>
  );
}
