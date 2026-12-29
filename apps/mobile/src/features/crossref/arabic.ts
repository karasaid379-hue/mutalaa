// The box of Quran text that the reader hands to the card and the panel: its font, its direction and its room against
// clipping are those of the reader (K-57 item 9).
import type { ComponentType, ReactNode } from 'react';

export type ArabicBox = ComponentType<{
  children: ReactNode;
  testID?: string;
  center?: boolean;
}>;
