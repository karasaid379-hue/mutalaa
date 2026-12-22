import { reloadAppAsync } from 'expo';
import { router, type ErrorBoundaryProps } from 'expo-router';
import { Text } from 'react-native';

import { t } from '@/lib/i18n';
import { Button, Screen } from '@/lib/ui';

import { useErrorReport } from '../useErrorReport';

/**
 * Root error boundary: it replaces the whole app tree, so the providers and the tab bar are gone. It takes errors
 * of the layouts and errors of the screen boundaries themselves.
 */
export function RootErrorScreen({ error, retry }: ErrorBoundaryProps) {
  useErrorReport(error, 'kok_siniri');
  return (
    <Screen testID="hata-kok">
      <Text accessibilityRole="header" className="text-lg">
        {t('hata.baslik')}
      </Text>
      <Button
        testID="hata-yeniden-dene"
        label={t('hata.yenidenDene')}
        onPress={() => void retry()}
      />
      <Button
        testID="hata-okumaya-don"
        label={t('genel.okumayaDon')}
        onPress={() => {
          // The navigator is unmounted here: the route change waits in the router's queue and runs once
          // `retry` has drawn the navigator again.
          router.replace('/oku');
          void retry();
        }}
      />
      <Button
        testID="hata-yeniden-yukle"
        label={t('hata.yenidenYukle')}
        onPress={() => void reloadAppAsync()}
      />
    </Screen>
  );
}
