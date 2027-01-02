// Public API of the developer tools (dev and internal builds only). In a public build Metro resolves every file of
// this folder to ./empty.ts (metro.config.js), so nothing here reaches that bundle. empty.ts must export the same
// names. An exported name differs from its component name: "DevToolsScreen", "DataLayerScreen", "DrawTestScreen",
// "MealSelectionScreen", "LinkTimingScreen" and "MushafAScreen" must not appear in a public bundle.
import type { ReactNode } from 'react';

import { DataLayerScreen } from './components/DataLayerScreen';
import { DevToolsScreen } from './components/DevToolsScreen';
import { DrawTestScreen } from './components/DrawTestScreen';
import { LinkTimingScreen } from './components/LinkTimingScreen';
import { MealSelectionScreen } from './components/MealSelectionScreen';
import { MushafAScreen } from './components/MushafAScreen';

export const DeveloperScreen: () => ReactNode = DevToolsScreen;
export const DatabaseScreen: () => ReactNode = DataLayerScreen;
export const DrawingScreen: (props: { section?: string }) => ReactNode = DrawTestScreen;
export const SelectionTrialScreen: () => ReactNode = MealSelectionScreen;
export const TimingTrialScreen: () => ReactNode = LinkTimingScreen;
export const MushafTrialScreen: () => ReactNode = MushafAScreen;
