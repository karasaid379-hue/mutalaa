import { motion, radius } from '@mutalaa/ui-tokens/tokens';
import { useEffect } from 'react';
import type { DimensionValue } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '../motion';
import { useThemeTokens } from '../theme';

interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  testID?: string;
}

/**
 * A placeholder of content that is loading (K-55: the one looping animation of the app). Not a NativeWind
 * animate-* class: those keep running on the UI thread after the element is gone (NativeWind issue 1875).
 */
export function Skeleton({ width = '100%', height = 16, testID }: SkeletonProps) {
  const tokens = useThemeTokens();
  const reduceMotion = useReduceMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) {
      opacity.set(1);
      return;
    }
    opacity.set(withRepeat(withTiming(0.5, { duration: motion.iskelet }), -1, true));
    return () => cancelAnimation(opacity);
  }, [opacity, reduceMotion]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View
      testID={testID}
      // It says nothing: the screen announces that it is loading, not every block of it.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        { width, height, borderRadius: radius.md, backgroundColor: tokens.yuzeyCukur },
        animated,
      ]}
    />
  );
}
