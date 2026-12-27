// One typed address of the index (A24.6): its label, the field, "Git" and, below them, what is wrong with what was
// typed. The keyboard's own key does the same as "Git"; the button is there for the keyboards without one.
import { radius, spacing, touchTarget } from '@mutalaa/ui-tokens/tokens';
import { useState } from 'react';
import { TextInput, View, type KeyboardTypeOptions, type ViewStyle } from 'react-native';

import { t } from '@/lib/i18n';
import { useThemeTokens } from '@/lib/theme';
import { scaleLimit, textStyle, ThemedText } from '@/lib/ui';
import { Button } from '@/lib/ui/reusables/button';
import { Text } from '@/lib/ui/reusables/text';

const target: ViewStyle = { minWidth: touchTarget, minHeight: touchTarget };

export interface AddressFieldProps {
  testID: string;
  label: string;
  placeholder: string;
  /** What "Git" does, for a screen reader: there is more than one. */
  action: string;
  keyboardType: KeyboardTypeOptions;
  /** What is wrong with what was submitted here. */
  error?: string;
  /** The text changed: what was said about it no longer holds. */
  onEdit: () => void;
  onSubmit: (text: string) => void;
}

export function AddressField({
  testID,
  label,
  placeholder,
  action,
  keyboardType,
  error,
  onEdit,
  onSubmit,
}: AddressFieldProps) {
  const tokens = useThemeTokens();
  const [text, setText] = useState('');
  // No line height: a text input cuts its letters with one.
  const { fontFamily, fontSize } = textStyle('govde');
  const submit = () => onSubmit(text);

  return (
    <View className="gap-1">
      <ThemedText rol="aciklama" ton="metinIkincil">
        {label}
      </ThemedText>
      <View className="flex-row items-center gap-2">
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          value={text}
          onChangeText={(next) => {
            setText(next);
            onEdit();
          }}
          onSubmitEditing={submit}
          // The keyboard stays after an address that is not found.
          submitBehavior="submit"
          returnKeyType="go"
          keyboardType={keyboardType}
          autoCorrect={false}
          autoCapitalize="none"
          placeholder={placeholder}
          placeholderTextColor={tokens.metinSoluk}
          maxFontSizeMultiplier={scaleLimit('govde')}
          style={{
            flex: 1,
            minHeight: touchTarget,
            paddingHorizontal: spacing['3'],
            borderWidth: 1,
            borderRadius: radius.md,
            borderColor: tokens.cizgiGuclu,
            backgroundColor: tokens.yuzeyUst,
            color: tokens.metin,
            fontFamily,
            fontSize,
          }}
        />
        <Button
          testID={`${testID}-git`}
          variant="outline"
          accessibilityLabel={action}
          style={target}
          onPress={submit}
        >
          <Text>{t('fihrist.git')}</Text>
        </Button>
      </View>
      {error === undefined ? null : (
        <ThemedText testID={`${testID}-hata`} ton="isaret" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
    </View>
  );
}
