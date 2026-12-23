import { View } from 'react-native';

import { t } from '../i18n';
import { ThemedText } from './ThemedText';

/** Marks a text that no editor has approved yet (K-25, K-42). */
export function UnverifiedBadge({ testID }: { testID?: string }) {
  return (
    <View
      testID={testID}
      className="self-start rounded-sm border border-input bg-muted px-2 py-0.5"
    >
      <ThemedText rol="etiket" ton="metinIkincil">
        {t('rozet.dogrulanmamis')}
      </ThemedText>
    </View>
  );
}
