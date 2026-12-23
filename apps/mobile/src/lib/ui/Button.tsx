import { Button as BaseButton, type ButtonProps as BaseButtonProps } from './reusables/button';
import { Text } from './reusables/text';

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
    <BaseButton accessibilityLabel={label} variant={variant} {...props}>
      <Text className="text-center">{label}</Text>
    </BaseButton>
  );
}
