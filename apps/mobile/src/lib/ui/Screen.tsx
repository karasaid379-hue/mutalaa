import { useTheme } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/lib/i18n';

import { ThemedText } from './ThemedText';

interface ScreenProps {
  testID: string;
  children: ReactNode;
}

/** Fills the screen while the content is short and lets it scroll once large text makes it taller. */
const scrollContent = { flexGrow: 1 } as const;

/**
 * Centred content inside the safe area, on the background of the theme. Headers come with the design set (A22).
 */
export function Screen({ testID, children }: ScreenProps) {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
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
export function PlaceholderScreen({ testID, children }: { testID: string; children?: ReactNode }) {
  return (
    <Screen testID={testID}>
      <ThemedText className="text-base">{t('genel.hazirlaniyor')}</ThemedText>
      {children}
    </Screen>
  );
}
