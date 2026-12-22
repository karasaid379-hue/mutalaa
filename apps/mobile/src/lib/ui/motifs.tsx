// The two ornaments of the design (Tasarım sistemi 7): thin line art in one colour. The colour is passed to the
// SVG itself; `currentColor` is not used (open Android crash report for it inside Defs).
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { useThemeTokens } from '../theme';

interface MotifProps {
  /** Defaults to the ornament colour of the theme. */
  color?: string;
}

/** Corner ornament of the frame, drawn in a 24 × 24 box for the top left corner. */
const CORNER = 'M2 22V8a6 6 0 0 1 6-6h14M6 22V10a4 4 0 0 1 4-4h12M2 2l6 6';

const corners = [
  { key: 'ust-sol', position: { top: 0, left: 0 }, transform: [] },
  { key: 'ust-sag', position: { top: 0, right: 0 }, transform: [{ scaleX: -1 }] },
  { key: 'alt-sol', position: { bottom: 0, left: 0 }, transform: [{ scaleY: -1 }] },
  { key: 'alt-sag', position: { bottom: 0, right: 0 }, transform: [{ rotate: '180deg' }] },
] as const;

/** A frame for a heading such as a sura name; it never lies behind a text. */
export function TezhipFrame({ color, children }: MotifProps & { children: ReactNode }) {
  const tokens = useThemeTokens();
  const stroke = color ?? tokens.sus;
  return (
    <View className="px-6 py-4">
      {corners.map(({ key, position, transform }) => (
        <View
          key={key}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[{ position: 'absolute', transform: [...transform] }, position]}
        >
          <Svg width={24} height={24} viewBox="0 0 24 24">
            <Path d={CORNER} stroke={stroke} strokeWidth={1} fill="none" />
          </Svg>
        </View>
      ))}
      {children}
    </View>
  );
}

/** A line with a small lozenge between two sections. */
export function SectionDivider({ color }: MotifProps) {
  const tokens = useThemeTokens();
  const stroke = color ?? tokens.sus;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center py-2"
    >
      <Svg width={160} height={12} viewBox="0 0 160 12">
        <Line x1={0} y1={6} x2={70} y2={6} stroke={stroke} strokeWidth={1} />
        <Path d="M80 1l5 5-5 5-5-5z" stroke={stroke} strokeWidth={1} fill="none" />
        <Line x1={90} y1={6} x2={160} y2={6} stroke={stroke} strokeWidth={1} />
      </Svg>
    </View>
  );
}
