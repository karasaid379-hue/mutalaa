// Numbered steps for the user on a screen of the developer tools.
import { View } from 'react-native';

import { ThemedText } from '@/lib/ui';

export function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <View className="gap-1">
      {steps.map((step, index) => (
        <ThemedText key={step}>{`${index + 1}. ${step}`}</ThemedText>
      ))}
    </View>
  );
}
