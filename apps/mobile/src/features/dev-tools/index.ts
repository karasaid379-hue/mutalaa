// Public API of the developer tools (dev and internal builds only). In a public build Metro resolves every file of
// this folder to ./empty.ts (metro.config.js), so nothing here reaches that bundle. empty.ts must export the same
// names. The exported name differs from the component name: "DevToolsScreen" must not appear in a public bundle.
import type { ReactNode } from 'react';

import { DevToolsScreen } from './components/DevToolsScreen';

export const DeveloperScreen: () => ReactNode = DevToolsScreen;
