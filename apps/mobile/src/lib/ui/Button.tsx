import { touchTarget } from '@mutalaa/ui-tokens/tokens';
import type { ViewStyle } from 'react-native';

import { withArabic } from './arabic-runs';

import { Button as BaseButton, type ButtonProps as BaseButtonProps } from './reusables/button';
import { Text } from './reusables/text';

// In style, not in a class: the target holds also where no class is compiled.
const target: ViewStyle = { minWidth: touchTarget, minHeight: touchTarget };

interface ButtonProps {
  /** Turkish text from t(); it is also the accessibility label. */
  label: string;
  /** Said instead of the label, when the label has a sign that should not be read out. */
  spoken?: string;
  /** Left out for the trigger of a dialog or a popover, which brings its own. */
  onPress?: () => void;
  testID?: string;
  variant?: BaseButtonProps['variant'];
  disabled?: boolean;
  /** One of a set of choices: said as selected. */
  selected?: boolean;
}

/** A button with a text label. */
export function Button({
  label,
  spoken = label,
  variant = 'outline',
  selected,
  ...props
}: ButtonProps) {
  return (
    <BaseButton
      accessibilityLabel={spoken}
      accessibilityState={selected === undefined ? undefined : { selected }}
      variant={variant}
      style={target}
      {...props}
    >
      <Text className="text-center">{withArabic(label)}</Text>
    </BaseButton>
  );
}
