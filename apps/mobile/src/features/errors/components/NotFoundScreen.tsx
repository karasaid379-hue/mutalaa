import { router } from 'expo-router';

import { t } from '@/lib/i18n';
import { Button, Screen, ThemedText } from '@/lib/ui';

/** An address that no route and no deep link resolves. */
export function NotFoundScreen() {
  return (
    <Screen testID="ekran-bulunamadi">
      <ThemedText accessibilityRole="header" className="text-base">
        {t('bulunamadi.aciklama')}
      </ThemedText>
      <Button
        testID="bulunamadi-arada-dene"
        label={t('bulunamadi.aradaDene')}
        onPress={() => router.replace('/ara')}
      />
      <Button
        testID="bulunamadi-okumaya-don"
        label={t('genel.okumayaDon')}
        onPress={() => router.replace('/oku')}
      />
    </Screen>
  );
}
