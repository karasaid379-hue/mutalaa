// The design showcase (A22.5). Without the flag the route redirects, also for a direct link; in a public build
// Metro replaces @/features/vitrin with an empty module (metro.config.js).
import { Redirect, useLocalSearchParams } from 'expo-router';

import { ShowcaseScreen } from '@/features/vitrin';
import { isFlagEnabled } from '@/lib/flags';

export default function Route() {
  const params = useLocalSearchParams();
  if (!isFlagEnabled('tasarimVitrini')) return <Redirect href="/ayarlar" />;
  // A new link starts the showcase again with its parameters.
  return <ShowcaseScreen key={JSON.stringify(params)} params={params} />;
}
