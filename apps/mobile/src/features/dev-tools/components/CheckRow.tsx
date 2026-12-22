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
}: {
  id: string;
  label: string;
  result?: CheckResult;
}) {
  const { colors } = useTheme();
  const status = `${label}: ${texts.durum[result?.status ?? 'bekliyor']}`;
  return (
    <View
      testID={`denetim-${id}`}
      accessible
      // The row is read as one element, so the detail belongs to its label.
      accessibilityLabel={result?.detail ? `${status}, ${result.detail}` : status}
      className="min-h-[48px] justify-center border-b py-1"
      style={{ borderColor: colors.border }}
    >
      <ThemedText className="text-base">{status}</ThemedText>
      {result?.detail ? <ThemedText className="text-sm">{result.detail}</ThemedText> : null}
    </View>
  );
}
