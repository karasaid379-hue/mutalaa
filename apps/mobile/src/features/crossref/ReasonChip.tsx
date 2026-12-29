// One reason of a row: why the target is listed (Bağlantı modeli 10).
import { View } from 'react-native';

import { ThemedText, withArabic } from '@/lib/ui';

export function ReasonChip({ text }: { text: string }) {
  return (
    <View className="rounded-sm border border-border px-2 py-0.5">
      <ThemedText rol="etiket">{withArabic(text)}</ThemedText>
    </View>
  );
}
