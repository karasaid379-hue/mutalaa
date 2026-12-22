import { touchTarget } from '@mutalaa/ui-tokens/tokens';
import { Pressable, type PressableProps, type ViewStyle } from 'react-native';

import { Icon, type IconProps } from './Icon';

interface IconButtonProps extends Omit<
  PressableProps,
  'accessibilityLabel' | 'children' | 'style'
> {
  icon: IconProps['icon'];
  /** Turkish text from t(); an icon alone says nothing to a screen reader. */
  label: string;
  ton?: IconProps['ton'];
  style?: ViewStyle;
}

const target: ViewStyle = {
  minWidth: touchTarget,
  minHeight: touchTarget,
  alignItems: 'center',
  justifyContent: 'center',
};

export function IconButton({ icon, label, ton, style, ...props }: IconButtonProps) {
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[target, style]}
    >
      <Icon icon={icon} ton={ton} />
    </Pressable>
  );
}
