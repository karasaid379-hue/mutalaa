// The end of an ayah inside the flow (A24.3; Tasarım sistemi 6). The sign and its number are made by the app and are
// no part of the canonical text (K-57 item 2). It is a span: draw it inside a QuranText.
import { ayahEnd } from '@mutalaa/reader-core';
import { Text } from 'react-native';

import { t } from '@/lib/i18n';
import { useThemeTokens } from '@/lib/theme';

export interface AyahMarkerProps {
  ayet: number;
  /** The ayah that is being read or listened to. */
  active?: boolean;
  /** The whole ayah is selected. */
  picked?: boolean;
  /** An ayah of prostration. */
  secde?: boolean;
  testID?: string;
  /** Selects the ayah. */
  onPress?: () => void;
}

export function AyahMarker({
  ayet,
  active = false,
  picked = false,
  secde = false,
  testID,
  onPress,
}: AyahMarkerProps) {
  const tokens = useThemeTokens();
  return (
    <Text
      testID={testID}
      accessibilityLabel={t('okuyucu.ayetSonu', { no: ayet })}
      accessibilityState={picked ? { selected: true } : undefined}
      onPress={onPress}
      style={[
        // On the ground of the active ayah this red cannot be read in Gece, so there it keeps the text colour.
        secde && !active && !picked ? { color: tokens.isaret } : null,
        // Never the colour alone: the end of the active and of the selected ayah is underlined too.
        active ? { backgroundColor: tokens.sesAyet, textDecorationLine: 'underline' } : null,
        picked ? { backgroundColor: tokens.secim, textDecorationLine: 'underline' } : null,
      ]}
    >
      {ayahEnd(ayet).mark}
    </Text>
  );
}
