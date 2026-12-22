import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/lib/i18n';

import { useThemeTokens } from '../theme';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';
import { ThemedText } from './ThemedText';

interface ScreenProps {
  testID: string;
  children: ReactNode;
  /** For a screen that opens as a modal: draws a close button above the content. */
  onClose?: () => void;
}

/** Fills the screen while the content is short and lets it scroll once large text makes it taller. */
const scrollContent = { flexGrow: 1 } as const;

/** Centred content inside the safe area, on the background of the theme. */
export function Screen({ testID, children, onClose }: ScreenProps) {
  const tokens = useThemeTokens();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.yuzey }}>
      {onClose ? (
        <View className="items-end px-2">
          <IconButton testID="kapat" icon={CloseIcon} label={t('genel.kapat')} onPress={onClose} />
        </View>
      ) : null}
      <ScrollView contentContainerStyle={scrollContent}>
        {/* grow, not flex-1: a zero basis would give the scroll view nothing to scroll. */}
        <View testID={testID} className="grow items-center justify-center gap-3 p-4">
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Screen of a route whose content a later phase builds. */
export function PlaceholderScreen({
  testID,
  children,
  onClose,
}: {
  testID: string;
  children?: ReactNode;
  onClose?: () => void;
}) {
  return (
    <Screen testID={testID} onClose={onClose}>
      <ThemedText>{t('genel.hazirlaniyor')}</ThemedText>
      {children}
    </Screen>
  );
}
