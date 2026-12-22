import { BottomTabBar, Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';

import { MiniPlayerSlot } from '@/features/audio';
import { ScreenErrorScreen } from '@/features/errors';
import { t, type MessageKey } from '@/lib/i18n';

// Replaces only the screen that failed; the tab bar stays. The nested layouts inherit it.
export const unstable_settings = { screenErrorBoundary: ScreenErrorScreen };

/** Text-only tabs; the icons are chosen in A22. */
function tabOptions(key: MessageKey, testID: string) {
  const label = t(key);
  // Without an own accessibility label iOS announces the English word "tab".
  return { title: label, tabBarAccessibilityLabel: label, tabBarButtonTestID: testID };
}

export default function Layout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // No icons yet: without these two the tab bar draws a missing-icon mark above each label.
        tabBarIcon: () => null,
        tabBarIconStyle: { display: 'none' },
      }}
      tabBar={(props) => (
        <View>
          <MiniPlayerSlot />
          <BottomTabBar {...props} />
        </View>
      )}
    >
      <Tabs.Screen name="oku" options={tabOptions('tab.oku', 'sekme-oku')} />
      <Tabs.Screen name="kutuphane" options={tabOptions('tab.kutuphane', 'sekme-kutuphane')} />
      <Tabs.Screen name="ara/index" options={tabOptions('tab.ara', 'sekme-ara')} />
      <Tabs.Screen name="defterim" options={tabOptions('tab.defterim', 'sekme-defterim')} />
      <Tabs.Screen name="ayarlar" options={tabOptions('tab.ayarlar', 'sekme-ayarlar')} />
    </Tabs>
  );
}
