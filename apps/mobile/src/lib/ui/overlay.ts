import type { ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, useThemeTokens } from '../theme';
import { useFontScale } from './font-scale';
import { tabBarHeight } from './TabLabel';

/**
 * The shadow of a popover or a list (Tasarım sistemi 4, level 2): the text colour at 8 %, 12 dp of blur, 2 dp down.
 * Gece has none: there the lighter ground sets the surface apart.
 */
export function useRaisedShadow(): ViewStyle | undefined {
  const theme = useTheme();
  const tokens = useThemeTokens();
  return theme === 'gece' ? undefined : { boxShadow: `0px 2px 12px ${tokens.metin}14` };
}

/** Room a popover or a list keeps free: the system bars and the tab bar, which it must not lie under. */
export function useOverlayInsets() {
  const safe = useSafeAreaInsets();
  const fontScale = useFontScale();
  return { top: safe.top, left: 8, right: 8, bottom: safe.bottom + tabBarHeight(fontScale) };
}
