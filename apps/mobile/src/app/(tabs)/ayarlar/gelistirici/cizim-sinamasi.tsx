// The drawing test of İ-33 (A24.0). `bolum` opens one of its panels, so that the back key returns to the overview.
// Without the flag the route redirects, also for a direct link; in a public build Metro replaces @/features/dev-tools
// with an empty module (metro.config.js).
import { Redirect, useLocalSearchParams } from 'expo-router';

import { DrawingScreen } from '@/features/dev-tools';
import { isFlagEnabled } from '@/lib/flags';

export default function Route() {
  const { bolum } = useLocalSearchParams<{ bolum?: string }>();
  if (!isFlagEnabled('gelistiriciMenusu')) return <Redirect href="/ayarlar" />;
  return <DrawingScreen section={bolum} />;
}
