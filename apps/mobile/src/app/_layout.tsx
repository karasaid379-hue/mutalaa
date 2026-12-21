import '../../global.css';

import { Stack } from 'expo-router';

// Placeholder root layout (A21.2): just enough for the bundler. Providers, error boundaries and the tab layout
// are built in A21.3.
export default function RootLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
