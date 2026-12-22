import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFontScale } from './font-scale';
import { tabBarHeight } from './TabLabel';

/** Room a popover or a list keeps free: the system bars and the tab bar, which it must not lie under. */
export function useOverlayInsets() {
  const safe = useSafeAreaInsets();
  const fontScale = useFontScale();
  return { top: safe.top, left: 8, right: 8, bottom: safe.bottom + tabBarHeight(fontScale) };
}
