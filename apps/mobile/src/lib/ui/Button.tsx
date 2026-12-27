import { touchTarget } from '@mutalaa/ui-tokens/tokens';
import type { ViewStyle } from 'react-native';

import { Button as BaseButton, type ButtonProps as BaseButtonProps } from './reusables/button';
import { Text } from './reusables/text';

// In style, not in a class: the target holds also where no class is compiled.
const target: ViewStyle = { minWidth: touchTarget, minHeight: touchTarget };

interface ButtonProps {
  /** Turkish text from t(); it is also the accessibility label. */
  label: string;
  /** Left out for the trigger of a dialog or a popover, which brings its own. */
  onPress?: () => void;
  testID?: string;
  variant?: BaseButtonProps['variant'];
  disabled?: boolean;
}

/** A button with a text label. */
export function Button({ label, variant = 'outline', ...props }: ButtonProps) {
  return (
    <BaseButton accessibilityLabel={label} variant={variant} style={target} {...props}>
      <Text className="text-center">{label}</Text>
    </BaseButton>
  );
}
