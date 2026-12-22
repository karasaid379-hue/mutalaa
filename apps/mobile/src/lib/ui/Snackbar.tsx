import { useEffect } from 'react';
import { AccessibilityInfo, View } from 'react-native';

import { t } from '../i18n';
import { Button } from './Button';
import { ThemedText } from './ThemedText';

interface SnackbarProps {
  message: string;
  /** Undoes what the message reports. */
  onUndo: () => void;
  testID?: string;
}

/** A message with an undo button. It has no timer of its own: the caller takes it away (Tasarım sistemi 9). */
export function Snackbar({ message, onUndo, testID }: SnackbarProps) {
  // A live region says nothing on iOS and seldom on Android when it is new on the screen.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${message}. ${t('genel.geriAl')}`);
  }, [message]);
  return (
    <View
      testID={testID}
      className="flex-row items-center gap-3 rounded-md border border-input bg-popover py-1 pl-4 pr-2"
    >
      <ThemedText rol="aciklama" className="flex-1">
        {message}
      </ThemedText>
      <Button label={t('genel.geriAl')} variant="link" onPress={onUndo} />
    </View>
  );
}
