// The top bar of the reader (A24.4, A24.5; Okuma deneyimi 4): where the reading is, the way to the index, the reading
// settings and the menu of the page. "Seç" comes with A25.
import { touchTarget } from '@mutalaa/ui-tokens/tokens';
import { router } from 'expo-router';
import { View, type ViewStyle } from 'react-native';

import { t, type MessageKey } from '@/lib/i18n';
import { Button, ThemedText } from '@/lib/ui';
import { Button as BaseButton } from '@/lib/ui/reusables/button';
import { Text } from '@/lib/ui/reusables/text';

import { useReader, type ReaderSheet } from '../hooks/useReader';

// In style, not in a class: the target holds also where no class is compiled.
const target: ViewStyle = { minWidth: touchTarget, minHeight: touchTarget };

/** A short button whose letters say nothing to a screen reader: its label does. */
function SheetButton({
  testID,
  sheet,
  letters,
  spoken,
}: {
  testID: string;
  sheet: ReaderSheet;
  letters: MessageKey;
  spoken: MessageKey;
}) {
  return (
    <BaseButton
      testID={testID}
      variant="ghost"
      accessibilityLabel={t(spoken)}
      className="px-2"
      style={target}
      onPress={() => useReader.setState({ sheet })}
    >
      <Text>{t(letters)}</Text>
    </BaseButton>
  );
}

export function ReaderTopBar({ title, hidden }: { title: string; hidden: boolean }) {
  return (
    <View
      testID="okuyucu-ust-cubuk"
      className="flex-row items-center gap-1 px-3 py-1"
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
      <SheetButton
        testID="okuma-ayarlari-ac"
        sheet="ayarlar"
        letters="okuyucu.ayarlarKisa"
        spoken="okuyucu.ayarlarAc"
      />
      <SheetButton
        testID="okuyucu-menu-ac"
        sheet="menu"
        letters="okuyucu.menuKisa"
        spoken="okuyucu.menuAc"
      />
    </View>
  );
}
