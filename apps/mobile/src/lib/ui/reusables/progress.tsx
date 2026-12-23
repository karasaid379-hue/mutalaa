// Adapted from React Native Reusables (kaynak.json).
import * as ProgressPrimitive from '@rn-primitives/progress';
import type { ComponentProps } from 'react';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';

import { t } from '../../i18n';
import { useReduceMotion } from '../../motion';
import { cn } from './utils';

type ProgressProps = ComponentProps<typeof ProgressPrimitive.Root> & {
  /** What is in progress, for a screen reader. */
  accessibilityLabel: string;
  indicatorClassName?: string;
};

function Progress({ className, value, indicatorClassName, ...props }: ProgressProps) {
  const clamped = Math.min(Math.max(value ?? 0, 0), 100);
  return (
    <ProgressPrimitive.Root
      value={clamped}
      // Turkish writes the sign first: "%40"; the primitive would say "40%".
      getValueLabel={(now, max) => t('genel.yuzde', { deger: Math.round((now / max) * 100) })}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-primary/20', className)}
      {...props}
    >
      <Indicator value={clamped} className={indicatorClassName} />
    </ProgressPrimitive.Root>
  );
}

function Indicator({ value, className }: { value: number; className?: string }) {
  const reduceMotion = useReduceMotion();
  const style = useAnimatedStyle(() => {
    const width = `${interpolate(value, [0, 100], [1, 100], Extrapolation.CLAMP)}%` as const;
    return { width: reduceMotion ? width : withSpring(width, { overshootClamping: true }) };
  }, [value, reduceMotion]);

  return (
    <ProgressPrimitive.Indicator asChild>
      <Animated.View
        testID="progress-indicator"
        style={style}
        className={cn('h-full bg-primary', className)}
      />
    </ProgressPrimitive.Indicator>
  );
}

export { Progress };
