// "Sayfa | Meal", the meal of a narrow screen (Okuma deneyimi 4). It goes with the top bar in focus mode.
import { View } from 'react-native';

import { t } from '@/lib/i18n';
import { Tabs, TabsList, TabsTrigger } from '@/lib/ui/reusables/tabs';
import { Text } from '@/lib/ui/reusables/text';

import { useReader } from '../hooks/useReader';
import type { MealTab } from '../layout';

export function ReaderTabs({ hidden }: { hidden: boolean }) {
  const tab = useReader((state) => state.tab);
  return (
    <View
      testID="okuyucu-sekmeler"
      className="px-3 pb-1"
      style={{ opacity: hidden ? 0 : 1 }}
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    >
      <Tabs value={tab} onValueChange={(next) => useReader.setState({ tab: next as MealTab })}>
        <TabsList>
          <TabsTrigger
            testID="sekme-sayfa"
            value="sayfa"
            accessibilityLabel={t('okuyucu.sekmeSayfa')}
          >
            <Text>{t('okuyucu.sekmeSayfa')}</Text>
          </TabsTrigger>
          <TabsTrigger testID="sekme-meal" value="meal" accessibilityLabel={t('okuyucu.sekmeMeal')}>
            <Text>{t('okuyucu.sekmeMeal')}</Text>
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </View>
  );
}
