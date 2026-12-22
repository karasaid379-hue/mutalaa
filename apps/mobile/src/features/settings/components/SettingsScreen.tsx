import { router } from 'expo-router';

import { isFlagEnabled } from '@/lib/flags';
import { t } from '@/lib/i18n';
import { Button, PlaceholderScreen } from '@/lib/ui';

/** Root of the settings tab; the list of settings is built in A32. */
export function SettingsScreen() {
  return (
    <PlaceholderScreen testID="ekran-ayarlar">
      {isFlagEnabled('gelistiriciMenusu') ? (
        <Button
          testID="ayarlar-gelistirici"
          label={t('ayarlar.gelistirici')}
          onPress={() => router.push('/ayarlar/gelistirici')}
        />
      ) : null}
    </PlaceholderScreen>
  );
}
