import { useTheme } from 'expo-router';
import { Pressable } from 'react-native';

import { ThemedText } from './ThemedText';

interface ButtonProps {
  /** Turkish text from t(); it is also the accessibility label. */
  label: string;
  onPress: () => void;
  testID: string;
}

/** Plain button with a 48 dp touch target. A22 replaces it with the design set. */
export function Button({ label, onPress, testID }: ButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      onPress={onPress}
      className="min-h-[48px] min-w-[48px] items-center justify-center rounded-lg border px-4"
      // The outline is all that marks the button, so it takes the text colour: the border colour of the library
      // theme is barely visible on its background.
      style={{ borderColor: colors.text }}
    >
      <ThemedText className="text-base">{label}</ThemedText>
    </Pressable>
  );
}
