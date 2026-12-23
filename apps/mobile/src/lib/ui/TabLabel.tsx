import { fontScaleLimit } from '@mutalaa/ui-tokens/tokens';
import { View, type ColorValue } from 'react-native';

import { Icon } from './Icon';
import type { LucideIcon } from './icons';
import { ThemedText } from './ThemedText';
import { textStyle } from './typography';

// expo-router draws a tab label at 10 sp on one line in a bar of 49 dp, so large text is cut off. This label
// replaces it (options.tabBarLabel) and the bar gets the height it needs.

/** The label and the icon follow the system font size up to this factor; five tabs share the width of a phone. */
export const TAB_LABEL_MAX_SCALE = fontScaleLimit.tab;
export const TAB_ICON_SIZE = 24;
/**
 * One line: every label is one word, and a word that does not fit on a line would be broken in two. It is drawn
 * smaller instead, down to this share of its size.
 */
const MIN_LABEL_SHRINK = 0.65;
/** Height of the bar of expo-router and the padding above and below one item, in dp. */
const LIBRARY_BAR_HEIGHT = 49;
const ITEM_PADDING = 5;

/** Height of the tab bar without the bottom inset. */
export function tabBarHeight(fontScale: number): number {
  const scale = Math.min(Math.max(fontScale, 1), TAB_LABEL_MAX_SCALE);
  const icon = Math.round(TAB_ICON_SIZE * scale);
  const label = textStyle('etiket').lineHeight * scale;
  return Math.max(LIBRARY_BAR_HEIGHT, Math.ceil(2 * ITEM_PADDING + icon + label));
}

/**
 * The icon of a tab with a bar above it when the tab is chosen: the two tab colours are about as light as each
 * other, so colour alone would not show it (Tasarım sistemi 9). The navigator draws both states on top of each
 * other and shows the focused one only for the chosen tab.
 */
export function TabIcon({
  icon,
  color,
  focused,
}: {
  icon: LucideIcon;
  color: string;
  focused: boolean;
}) {
  return (
    <View>
      {focused ? (
        <View
          testID="gosterge-sekme"
          style={{
            position: 'absolute',
            top: -4,
            left: 0,
            right: 0,
            height: 3,
            borderRadius: 2,
            backgroundColor: color,
          }}
        />
      ) : null}
      <Icon icon={icon} color={color} size={TAB_ICON_SIZE} maxScale={TAB_LABEL_MAX_SCALE} />
    </View>
  );
}

export function TabLabel({ text, color }: { text: string; color: ColorValue }) {
  return (
    <ThemedText
      rol="etiket"
      maxFontSizeMultiplier={TAB_LABEL_MAX_SCALE}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={MIN_LABEL_SHRINK}
      // The navigator says which colour the active and the other tabs take. The full width of the tab is what the
      // label is fitted into.
      style={{ color, textAlign: 'center', alignSelf: 'stretch' }}
    >
      {text}
    </ThemedText>
  );
}
