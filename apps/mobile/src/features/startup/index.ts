// App start wiring that needs more than one layer (A21.3 opening order). Importing this module runs it; the root
// layout imports it before anything is drawn.
//
// The order is fixed by the imports: '@/features/settings' opens MMKV and loads the settings record while it is
// evaluated, so `getState()` below is final.
import { preventAutoHideAsync } from 'expo-splash-screen';

import { useSettings } from '@/features/settings';
import * as telemetry from '@/lib/telemetry';

// Kept until DbGate has opened the databases, or until the root error screen is drawn.
preventAutoHideAsync().catch(() => undefined);

telemetry.init(useSettings.getState());

useSettings.subscribe((state, previous) => {
  if (state.hataRaporlari !== previous.hataRaporlari) {
    void telemetry.setEnabled(state.hataRaporlari);
  }
});
