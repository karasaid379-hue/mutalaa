// Adapted from React Native Reusables (kaynak.json).
import type { ComponentProps } from 'react';
import { Pressable } from 'react-native';
import Animated from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props =
  | (ComponentProps<typeof Animated.View> & { as?: 'View' })
  | (ComponentProps<typeof AnimatedPressable> & { as: 'Pressable' });

/** A view with entering and exiting animations; as="Pressable" when a slot hands it a press handler. */
function NativeOnlyAnimatedView(props: Props) {
  if (props.as === 'Pressable') return <AnimatedPressable {...props} />;
  return <Animated.View {...props} />;
}

export { NativeOnlyAnimatedView };
