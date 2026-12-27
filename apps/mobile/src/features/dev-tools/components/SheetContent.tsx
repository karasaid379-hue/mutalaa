// The content of the sheet trial: a close button, a text input and more text than fits (A24.0).
import { TextInput, View } from 'react-native';

import { useThemeTokens } from '@/lib/theme';
import { CloseIcon, IconButton, textStyle, ThemedText } from '@/lib/ui';

import { texts } from '../texts';

const t = texts.cizim;

export type SheetKind = keyof typeof t.altSayfaAc;

export interface SheetProps {
  /** Called when the sheet is gone. */
  onClose: () => void;
}

const PARAGRAPHS = Array.from({ length: 30 }, (_, index) => index + 1);

export function SheetContent({
  kind,
  onClose,
}: {
  kind: SheetKind;
  /** Asks the sheet to close. */
  onClose: () => void;
}) {
  const tokens = useThemeTokens();
  return (
    <View testID={`alt-sayfa-${kind}`} className="gap-3 p-4">
      <View className="flex-row items-center justify-between">
        <ThemedText rol="alt-baslik" accessibilityRole="header">
          {t.altSayfaAc[kind]}
        </ThemedText>
        <IconButton
          testID={`alt-sayfa-${kind}-kapat`}
          icon={CloseIcon}
          label={t.kapat}
          onPress={onClose}
        />
      </View>
      <TextInput
        testID={`alt-sayfa-${kind}-yazi`}
        accessibilityLabel={t.yaziAlani}
        placeholder={t.yaziAlani}
        placeholderTextColor={tokens.metinIkincil}
        className="min-h-[48px] rounded-md border border-input px-3"
        style={[textStyle('govde'), { lineHeight: undefined, color: tokens.metin }]}
      />
      {PARAGRAPHS.map((no) => (
        <ThemedText key={no}>{t.denemeParagrafi.replace('{no}', String(no))}</ThemedText>
      ))}
    </View>
  );
}
