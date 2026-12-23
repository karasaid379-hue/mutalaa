import { touchTarget } from '@mutalaa/ui-tokens/tokens';
import { Pressable, type PressableProps, type ViewStyle } from 'react-native';

import { Icon, type IconProps } from './Icon';
import { cn } from './reusables/utils';

interface IconButtonProps extends Omit<
  PressableProps,
  'accessibilityLabel' | 'children' | 'style' | 'className'
> {
  icon: IconProps['icon'];
  /** Turkish text from t(); an icon alone says nothing to a screen reader. */
  label: string;
  ton?: IconProps['ton'];
  style?: ViewStyle;
}

// In style, not in a class: the target holds also where no class is compiled.
const target: ViewStyle = { minWidth: touchTarget, minHeight: touchTarget };

export function IconButton({ icon, label, ton, style, ...props }: IconButtonProps) {
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={label}
      // Pressed and disabled are seen as on the other buttons.
      className={cn(
        'items-center justify-center rounded-md active:bg-accent',
        props.disabled && 'opacity-50',
      )}
      style={[target, style]}
    >
      <Icon icon={icon} ton={ton} />
    </Pressable>
  );
}
