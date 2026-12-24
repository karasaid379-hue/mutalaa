import { reloadAppAsync } from 'expo';
import { router, type ErrorBoundaryProps } from 'expo-router';
import { hide as hideSplashScreen } from 'expo-splash-screen';
import { useEffect } from 'react';

import { t } from '@/lib/i18n';
import { Button, Screen, ThemedText } from '@/lib/ui';

import { useErrorReport } from '../useErrorReport';

/**
 * Root error boundary: it replaces the whole app tree, so the providers and the tab bar are gone. It takes errors
 * of the layouts and errors of the screen boundaries themselves.
 */
export function RootErrorScreen({ error, retry }: ErrorBoundaryProps) {
  useErrorReport(error, 'kok_siniri');
  // The error can come before the app has drawn anything.
  useEffect(() => hideSplashScreen(), []);
  return (
    <Screen testID="hata-kok">
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {t('hata.baslik')}
      </ThemedText>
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
