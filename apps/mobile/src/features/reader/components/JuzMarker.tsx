// The start of a juz (A24.3; Tasarım sistemi 6).
import { View } from 'react-native';

import { t } from '@/lib/i18n';
import { SectionDivider, ThemedText } from '@/lib/ui';

export function JuzMarker({ no }: { no: number }) {
  return (
    <View testID={`cuz-${no}`} className="items-center">
      <ThemedText rol="etiket" ton="metinIkincil">
        {t('okuyucu.cuz', { no })}
      </ThemedText>
      <SectionDivider />
    </View>
  );
}
