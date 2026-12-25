// The same content for both sheet libraries: a close button, a text input and more text than fits (A24.0).
import type { ComponentType } from 'react';
import { View, type TextInputProps } from 'react-native';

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
  Input,
  onClose,
}: {
  kind: SheetKind;
  /** The input of the library, or that of React Native. */
  Input: ComponentType<TextInputProps>;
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
      <Input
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
