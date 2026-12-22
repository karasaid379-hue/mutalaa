import { router } from 'expo-router';
import { Text } from 'react-native';

import { t } from '@/lib/i18n';
import { Button, Screen } from '@/lib/ui';

/** An address that no route and no deep link resolves. */
export function NotFoundScreen() {
  return (
    <Screen testID="ekran-bulunamadi">
      <Text className="text-base">{t('bulunamadi.aciklama')}</Text>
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
