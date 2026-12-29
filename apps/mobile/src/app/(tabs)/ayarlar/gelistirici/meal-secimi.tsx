// The meal selection trial of İ-35 (A25.1). Without the flag the route redirects, also for a direct link; in a public
// build Metro replaces @/features/dev-tools with an empty module (metro.config.js).
import { Redirect } from 'expo-router';

import { SelectionTrialScreen } from '@/features/dev-tools';
import { isFlagEnabled } from '@/lib/flags';

export default function Route() {
  if (!isFlagEnabled('gelistiriciMenusu')) return <Redirect href="/ayarlar" />;
  return <SelectionTrialScreen />;
}
