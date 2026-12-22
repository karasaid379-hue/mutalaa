import { useTheme } from 'expo-router';
import { Text, type TextProps } from 'react-native';

/**
 * Text in the text colour of the theme. Every text of the app is drawn with it: a Text without a colour takes the
 * system's, which on Android is light in the dark appearance whatever lies below it.
 */
export function ThemedText({ style, ...props }: TextProps) {
  const { colors } = useTheme();
  return <Text {...props} style={[{ color: colors.text }, style]} />;
}
