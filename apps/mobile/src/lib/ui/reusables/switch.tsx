// Adapted from React Native Reusables (kaynak.json).
import * as SwitchPrimitive from '@rn-primitives/switch';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { t } from '../../i18n';
import { cn } from './utils';

type SwitchProps = ComponentProps<typeof SwitchPrimitive.Root> & {
  /** What the switch turns on. */
  accessibilityLabel: string;
};

/** The press target is 48 dp high; the track drawn inside it is smaller. */
function Switch({ className, ...props }: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      // The primitive would announce the English words "on" and "off".
      aria-valuetext={t(props.checked ? 'genel.acik' : 'genel.kapali')}
      className={cn(
        'min-h-12 min-w-14 items-center justify-center',
        props.disabled && 'opacity-50',
        className,
      )}
      {...props}
    >
      <View
        testID="switch-track"
        className={cn(
          'h-8 w-14 flex-row items-center rounded-full px-1',
          props.checked ? 'justify-end bg-primary' : 'justify-start bg-input',
        )}
      >
        <SwitchPrimitive.Thumb className="h-6 w-6 rounded-full bg-background" />
      </View>
    </SwitchPrimitive.Root>
  );
}

export { Switch };
