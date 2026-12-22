// Screen error boundaries (unstable_settings.screenErrorBoundary): they replace one screen; the tab bar stays.
// Keep them plain: an error thrown here goes to the root boundary.
import { router, type ErrorBoundaryProps } from 'expo-router';
import { Text } from 'react-native';

import { t } from '@/lib/i18n';
import { Button, Screen } from '@/lib/ui';

import { useErrorReport } from '../useErrorReport';

interface SecondAction {
  testID: string;
  label: string;
  onPress: () => void;
}

function ErrorScreen({ error, retry, second }: ErrorBoundaryProps & { second: SecondAction }) {
  useErrorReport(error, 'ekran_siniri');
  return (
    <Screen testID="hata-ekran">
      <Text accessibilityRole="header" className="text-lg">
        {t('hata.baslik')}
      </Text>
      <Button
        testID="hata-yeniden-dene"
        label={t('hata.yenidenDene')}
        onPress={() => void retry()}
      />
      <Button {...second} />
    </Screen>
  );
}

export function ScreenErrorScreen(props: ErrorBoundaryProps) {
  return (
    <ErrorScreen
      {...props}
      second={{
        testID: 'hata-okumaya-don',
        label: t('genel.okumayaDon'),
        onPress: () => router.navigate('/oku'),
      }}
    />
  );
}

/** Boundary of the Oku stack: the reader itself failed, so the way out is the library. */
export function ReaderErrorScreen(props: ErrorBoundaryProps) {
  return (
    <ErrorScreen
      {...props}
      second={{
        testID: 'hata-kutuphaneye-git',
        label: t('hata.kutuphaneyeGit'),
        onPress: () => router.navigate('/kutuphane'),
      }}
    />
  );
}
