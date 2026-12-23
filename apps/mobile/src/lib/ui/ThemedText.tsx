import { type ColorName, type TypeRole } from '@mutalaa/ui-tokens/tokens';
import {
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  type TextProps,
  type TextStyle,
} from 'react-native';

import { usePreview } from '../preview';
import { useThemeTokens } from '../theme';
import { cappedLineHeight, scaleLimit, textStyle } from './typography';

export interface ThemedTextProps extends TextProps {
  /** Type role: family, size and line height. */
  rol?: TypeRole;
  /** Token colour of the text. */
  ton?: ColorName;
  /** Slider step of a reading role. */
  kademe?: number;
}

/**
 * Text of a type role in a token colour. Every text of the app is drawn with it: a Text without a colour takes the
 * system's, which on Android is light in the dark appearance whatever lies below it. `className` is for layout;
 * sizes and colours come from the role and the tone, or from `style`.
 */
export function ThemedText({
  rol = 'govde',
  ton = 'metin',
  kademe,
  style,
  maxFontSizeMultiplier,
  allowFontScaling,
  ...props
}: ThemedTextProps) {
  const tokens = useThemeTokens();
  const { fontScale } = useWindowDimensions();
  // The showcase stands in for a system font scale; then React Native must not scale a second time.
  const simulated = usePreview((state) => state.textScale);
  const limit = maxFontSizeMultiplier ?? scaleLimit(rol);
  const flat = StyleSheet.flatten([{ color: tokens[ton] }, textStyle(rol, kademe), style]);
  let { fontSize, lineHeight } = flat as TextStyle;

  if (simulated !== null) {
    const factor = Math.min(simulated, limit ?? simulated);
    if (fontSize !== undefined) fontSize *= factor;
    if (lineHeight !== undefined) lineHeight *= factor;
  } else if (lineHeight !== undefined) {
    lineHeight = cappedLineHeight(lineHeight, limit ?? undefined, fontScale, Platform.OS);
  }

  return (
    <Text
      {...props}
      allowFontScaling={simulated === null ? allowFontScaling : false}
      maxFontSizeMultiplier={limit}
      style={[flat, { fontSize, lineHeight }]}
    />
  );
}
