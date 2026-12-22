import { Text, View } from 'react-native';

import { t } from '@/lib/i18n';

import type { CheckResult } from '../native-checks';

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
  const status = t(result ? `gelistirici.durum.${result.status}` : 'gelistirici.durum.bekliyor');
  return (
    <View
      testID={`denetim-${id}`}
      accessible
      accessibilityLabel={`${label}: ${status}`}
      className="min-h-[48px] justify-center border-b py-1"
    >
      <Text className="text-base">{`${label}: ${status}`}</Text>
      {result?.detail ? <Text className="text-sm">{result.detail}</Text> : null}
    </View>
  );
}
