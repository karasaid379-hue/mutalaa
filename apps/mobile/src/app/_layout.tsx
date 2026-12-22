// Must stay the first import: it opens MMKV, loads the settings and starts telemetry (A21.3 opening order).
import '@/features/startup';
import '../../global.css';

import { PortalHost } from '@rn-primitives/portal';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DbGate } from '@/db/DbGate';
import { RootErrorScreen } from '@/features/errors';
import { useSettings } from '@/features/settings';
import { queryClient } from '@/lib/query';
import { ThemeProvider } from '@/lib/theme';
import { BehindModals } from '@/lib/ui';

// Keeps the tabs under a modal or a not-found screen that the app is opened with; without it the modals are drawn
// as plain cards there.
export const unstable_settings = { anchor: '(tabs)' };

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  // The boundary replaces the providers of RootLayout, so it brings the theme itself.
  const theme = useSettings((state) => state.theme);
  return (
    <ThemeProvider preference={theme}>
      <RootErrorScreen error={error} retry={retry} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const theme = useSettings((state) => state.theme);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider preference={theme}>
          <QueryClientProvider client={queryClient}>
            <DbGate>
              <BehindModals>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="not/[id]" options={{ presentation: 'fullScreenModal' }} />
                  <Stack.Screen name="hatim/yeni" options={{ presentation: 'modal' }} />
                </Stack>
              </BehindModals>
              {/* After the navigator, so that portals are drawn above the screens. */}
              <PortalHost />
            </DbGate>
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
