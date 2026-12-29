// The top bar of the reader (A24.4, A24.5; Okuma deneyimi 4): where the reading is, the way to the index, "Seç", the
// reading settings and the menu of the page. At the accessibility sizes of the system font the title takes a row of its
// own.
import { touchTarget } from '@mutalaa/ui-tokens/tokens';
import { router } from 'expo-router';
import { View, type ViewStyle } from 'react-native';

import { t, type MessageKey } from '@/lib/i18n';
import { Button, ThemedText, useFontScale } from '@/lib/ui';
import { Button as BaseButton } from '@/lib/ui/reusables/button';
import { Text } from '@/lib/ui/reusables/text';

import { useReader, type ReaderSheet } from '../hooks/useReader';
import { ONE_COLUMN_SCALE } from '../layout';
import { startSelecting, stopSelecting } from '../selection/pick';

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

/** "Seç": the next words are the ends of a selection; pressed again it ends. */
function SelectButton() {
  const selecting = useReader((state) => state.selecting);
  return (
    <BaseButton
      testID="secim-ac"
      variant={selecting ? 'secondary' : 'ghost'}
      accessibilityLabel={t('secim.sec')}
      accessibilityState={{ selected: selecting }}
      className="px-2"
      style={target}
      onPress={selecting ? stopSelecting : startSelecting}
    >
      <Text>{t('secim.sec')}</Text>
    </BaseButton>
  );
}

export interface ReaderTopBarProps {
  title: string;
  /** The title as a screen reader says it, where the written one is short ("s. 42"). */
  spokenTitle?: string;
  hidden: boolean;
}

export function ReaderTopBar({ title, spokenTitle, hidden }: ReaderTopBarProps) {
  const large = useFontScale() >= ONE_COLUMN_SCALE;
  return (
    <View
      testID="okuyucu-ust-cubuk"
      className={large ? 'gap-1 px-3 py-1' : 'flex-row items-center gap-1 px-3 py-1'}
      // In focus mode it keeps its room, so that the text does not jump under the eyes.
      style={{ opacity: hidden ? 0 : 1 }}
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    >
      <ThemedText
        rol="alt-baslik"
        accessibilityRole="header"
        accessibilityLabel={spokenTitle}
        className={large ? undefined : 'flex-1'}
      >
        {title}
      </ThemedText>
      <View
        testID="okuyucu-ust-dugmeler"
        className={
          large ? 'flex-row items-center justify-end gap-1' : 'flex-row items-center gap-1'
        }
      >
        <Button
          testID="fihrist-ac"
          variant="ghost"
          label={t('okuyucu.fihrist')}
          onPress={() => router.push('/oku/fihrist')}
        />
        <SelectButton />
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
    </View>
  );
}
