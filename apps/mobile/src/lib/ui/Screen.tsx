import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/lib/i18n';

interface ScreenProps {
  testID: string;
  children: ReactNode;
}

/** Centred content inside the safe area. Headers come with the design set (A22). */
export function Screen({ testID, children }: ScreenProps) {
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <View testID={testID} className="flex-1 items-center justify-center gap-3 p-4">
        {children}
      </View>
    </SafeAreaView>
  );
}

/** Screen of a route whose content a later phase builds. */
export function PlaceholderScreen({ testID, children }: { testID: string; children?: ReactNode }) {
  return (
    <Screen testID={testID}>
      <Text className="text-base">{t('genel.hazirlaniyor')}</Text>
      {children}
    </Screen>
  );
}
