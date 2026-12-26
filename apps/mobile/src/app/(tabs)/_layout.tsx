import { BottomTabBar, Tabs } from 'expo-router/js-tabs';
import { Platform, View, type ColorValue } from 'react-native';

import { MiniPlayerSlot } from '@/features/audio';
import { ScreenErrorScreen } from '@/features/errors';
import { useBarsHidden } from '@/lib/focus-mode';
import { t, type MessageKey } from '@/lib/i18n';
import { useThemeTokens } from '@/lib/theme';
import {
  KhatmIcon,
  LibraryIcon,
  ReadIcon,
  SearchIcon,
  SettingsIcon,
  TAB_ICON_SIZE,
  TAB_LABEL_MAX_SCALE,
  tabBarHeight,
  TabIcon,
  TabLabel,
  useFontScale,
  type LucideIcon,
} from '@/lib/ui';

// Replaces only the screen that failed; the tab bar stays. The nested layouts inherit it.
export const unstable_settings = { screenErrorBoundary: ScreenErrorScreen };

/** The tabs in the order of the bar. */
const TABS: readonly {
  name: string;
  label: MessageKey;
  testID: string;
  icon: LucideIcon;
}[] = [
  { name: 'oku', label: 'tab.oku', testID: 'sekme-oku', icon: ReadIcon },
  { name: 'kutuphane', label: 'tab.kutuphane', testID: 'sekme-kutuphane', icon: LibraryIcon },
  { name: 'ara/index', label: 'tab.ara', testID: 'sekme-ara', icon: SearchIcon },
  { name: 'defterim', label: 'tab.defterim', testID: 'sekme-defterim', icon: KhatmIcon },
  { name: 'ayarlar', label: 'tab.ayarlar', testID: 'sekme-ayarlar', icon: SettingsIcon },
];

export default function Layout() {
  const fontScale = useFontScale();
  const tokens = useThemeTokens();
  const barsHidden = useBarsHidden();
  const iconSize = Math.round(
    TAB_ICON_SIZE * Math.min(Math.max(fontScale, 1), TAB_LABEL_MAX_SCALE),
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Also on a tablet, where the library would put the label beside the icon: the bar is measured for one
        // above the other.
        tabBarLabelPosition: 'below-icon',
        // The library mixes the text colour for the other tabs, which falls below the contrast limit.
        tabBarActiveTintColor: tokens.baglanti,
        tabBarInactiveTintColor: tokens.metinIkincil,
        tabBarIconStyle: { width: iconSize, height: iconSize },
      }}
      tabBar={(props) => (
        <View>
          <MiniPlayerSlot />
          {/* Focus mode of the reader takes the bar away. */}
          {barsHidden ? null : (
            <BottomTabBar
              {...props}
              // A height given here replaces the library's, which includes the bottom inset.
              style={{ height: tabBarHeight(fontScale) + props.insets.bottom }}
            />
          )}
        </View>
      )}
    >
      {TABS.map(({ name, label, testID, icon }, index) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: t(label),
            tabBarIcon: ({ color, focused }: { color: ColorValue; focused: boolean }) => (
              <TabIcon icon={icon} color={String(color)} focused={focused} />
            ),
            tabBarLabel: ({ color }: { color: ColorValue }) => (
              <TabLabel text={t(label)} color={color} />
            ),
            // iOS draws a tab as a button and says nothing about its place; Android's tab list does.
            tabBarAccessibilityLabel:
              Platform.OS === 'ios'
                ? t('tab.konum', { ad: t(label), sira: index + 1, toplam: TABS.length })
                : t(label),
            tabBarButtonTestID: testID,
          }}
        />
      ))}
    </Tabs>
  );
}
