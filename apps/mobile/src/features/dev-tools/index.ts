// Public API of the developer tools (dev and internal builds only). In a public build Metro resolves every file of
// this folder to ./empty.ts (metro.config.js), so nothing here reaches that bundle. empty.ts must export the same
// names. An exported name differs from its component name: "DevToolsScreen" and "DataLayerScreen" must not appear in a
// public bundle.
import type { ReactNode } from 'react';

import { DataLayerScreen } from './components/DataLayerScreen';
import { DevToolsScreen } from './components/DevToolsScreen';

export const DeveloperScreen: () => ReactNode = DevToolsScreen;
export const DatabaseScreen: () => ReactNode = DataLayerScreen;
