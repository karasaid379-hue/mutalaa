import { Stack } from 'expo-router';

import { ReaderErrorScreen } from '@/features/errors';

// Overrides the boundary of the tab layout for the screens of this stack.
export const unstable_settings = { screenErrorBoundary: ReaderErrorScreen };

export default function Layout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
