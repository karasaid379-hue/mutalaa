// The top bar of the reader (A24.4; Okuma deneyimi 4): where the reading is, and the way to the index. "Aa" and "…"
// come with A24.5, "Seç" with A25.
import { router } from 'expo-router';
import { View } from 'react-native';

import { t } from '@/lib/i18n';
import { Button, ThemedText } from '@/lib/ui';

export function ReaderTopBar({ title, hidden }: { title: string; hidden: boolean }) {
  return (
    <View
      testID="okuyucu-ust-cubuk"
      className="flex-row items-center gap-2 px-3 py-1"
      // In focus mode it keeps its room, so that the text does not jump under the eyes.
      style={{ opacity: hidden ? 0 : 1 }}
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    >
      <ThemedText rol="alt-baslik" accessibilityRole="header" className="flex-1">
        {title}
      </ThemedText>
      <Button
        testID="fihrist-ac"
        variant="ghost"
        label={t('okuyucu.fihrist')}
        onPress={() => router.push('/oku/fihrist')}
      />
    </View>
  );
}
