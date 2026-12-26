// Behind an ayah of prostration (A24.3; K-57 item 2): words and a red line at the side. The sign U+06E9 is part of the
// text and is not drawn a second time.
import { View } from 'react-native';

import { t } from '@/lib/i18n';
import { useThemeTokens } from '@/lib/theme';
import { ThemedText } from '@/lib/ui';

export function SecdeMarker({ ayah }: { ayah: string }) {
  const tokens = useThemeTokens();
  return (
    <View
      testID={`secde-${ayah}`}
      // At the right: the side where an Arabic line starts.
      className="self-end border-r-4 pr-2"
      style={{ borderRightColor: tokens.isaret }}
    >
      <ThemedText rol="etiket" ton="isaret">
        {t('okuyucu.secdeAyeti')}
      </ThemedText>
    </View>
  );
}
