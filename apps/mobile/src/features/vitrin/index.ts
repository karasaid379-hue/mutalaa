// Public API of the design showcase (dev and internal builds only). In a public build Metro resolves every file of
// this folder to ./empty.ts (metro.config.js), so nothing here reaches that bundle. empty.ts must export the same
// names. The exported name differs from the component name: "VitrinScreen" must not appear in a public bundle.
import type { ReactNode } from 'react';

import { VitrinScreen } from './components/VitrinScreen';
import type { RouteParams } from './params';

export const ShowcaseScreen: (props: { params: RouteParams }) => ReactNode = VitrinScreen;
