import { useWindowDimensions } from 'react-native';

import { usePreview } from '../preview';

/** The system font scale, or the one the showcase stands in for. */
export function useFontScale(): number {
  const { fontScale } = useWindowDimensions();
  const simulated = usePreview((state) => state.textScale);
  return simulated ?? fontScale;
}
