// State of the data layer and the device test (A23.6). Without the flag the route redirects, also for a direct link; in
// a public build Metro replaces @/features/dev-tools with an empty module (metro.config.js).
import { Redirect } from 'expo-router';

import { DatabaseScreen } from '@/features/dev-tools';
import { isFlagEnabled } from '@/lib/flags';

export default function Route() {
  if (!isFlagEnabled('gelistiriciMenusu')) return <Redirect href="/ayarlar" />;
  return <DatabaseScreen />;
}
