import { Pressable, Text } from 'react-native';

interface ButtonProps {
  /** Turkish text from t(); it is also the accessibility label. */
  label: string;
  onPress: () => void;
  testID: string;
}

/** Plain button with a 48 dp touch target. A22 replaces it with the design set. */
export function Button({ label, onPress, testID }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      onPress={onPress}
      className="min-h-[48px] min-w-[48px] items-center justify-center rounded-lg border px-4"
    >
      <Text className="text-base">{label}</Text>
    </Pressable>
  );
}
