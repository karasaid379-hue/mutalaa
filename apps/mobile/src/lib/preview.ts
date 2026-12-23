// Preferences held in memory that win over the saved ones while the design showcase is open (A22.5). A store and
// not a provider: dialogs and menus are drawn by the PortalHost of the root layout, outside the showcase.
import { create } from 'zustand';

import type { ThemeName } from './theme/resolve';

export interface Preview {
  theme: ThemeName | null;
  /** Added to the system setting (useReduceMotion). A32 feeds the saved preference in the same way. */
  reduceMotion: boolean;
  /** Stands in for the system font size; null leaves React Native's own scaling on. */
  textScale: number | null;
}

export const NO_PREVIEW: Preview = { theme: null, reduceMotion: false, textScale: null };

export const usePreview = create<Preview>(() => NO_PREVIEW);
