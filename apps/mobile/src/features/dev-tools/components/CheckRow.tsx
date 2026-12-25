import { useTheme } from 'expo-router';
import { View } from 'react-native';

import { ThemedText } from '@/lib/ui';

import type { CheckResult } from '../native-checks';
import { texts } from '../texts';

/** One check: its name and the outcome. No outcome yet means that it is still waiting. */
export function CheckRow({
  id,
  label,
  result,
  waiting,
}: {
  id: string;
  label: string;
  result?: CheckResult;
  /** Detail while there is no outcome. */
  waiting?: string;
}) {
  const { colors } = useTheme();
  const detail = result ? result.detail : waiting;
  const status = `${label}: ${texts.durum[result?.status ?? 'bekliyor']}`;
  return (
    <View
      testID={`denetim-${id}`}
      accessible
      // The row is read as one element, so the detail belongs to its label.
      accessibilityLabel={detail ? `${status}, ${detail}` : status}
      className="min-h-[48px] justify-center border-b py-1"
      style={{ borderColor: colors.border }}
    >
      <ThemedText>{status}</ThemedText>
      {detail ? <ThemedText rol="aciklama">{detail}</ThemedText> : null}
    </View>
  );
}
