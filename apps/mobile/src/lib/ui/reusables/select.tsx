// Adapted from React Native Reusables (kaynak.json).
import * as SelectPrimitive from '@rn-primitives/select';
import { motion } from '@mutalaa/ui-tokens/tokens';
import { Fragment, type ComponentProps } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { FullWindowOverlay as RNFullWindowOverlay } from 'react-native-screens';

import { useReduceMotion } from '../../motion';
import { Icon } from '../Icon';
import { CheckIcon, ExpandIcon } from '../icons';
import { ModalLayer } from '../modal-layer';
import { useOverlayInsets, useRaisedShadow } from '../overlay';
import type { ThemedTextProps } from '../ThemedText';
import { NativeOnlyAnimatedView } from './native-only-animated-view';
import { Text } from './text';
import { cn } from './utils';

type Option = SelectPrimitive.Option;

const Select = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;

const FullWindowOverlay = Platform.OS === 'ios' ? RNFullWindowOverlay : Fragment;

/** The chosen label, or the placeholder while nothing is chosen. */
function SelectValue({ placeholder, ...props }: ThemedTextProps & { placeholder: string }) {
  const { value } = SelectPrimitive.useRootContext();
  return (
    <Text ton={value ? 'metin' : 'metinIkincil'} {...props}>
      {value?.label ?? placeholder}
    </Text>
  );
}

function SelectTrigger({
  className,
  placeholder,
  ...props
}: Omit<ComponentProps<typeof SelectPrimitive.Trigger>, 'children' | 'accessibilityLabel'> & {
  accessibilityLabel: string;
  placeholder: string;
}) {
  const { value } = SelectPrimitive.useRootContext();
  return (
    <SelectPrimitive.Trigger
      // The label replaces the text inside for a screen reader, so the value is given on its own.
      accessibilityValue={{ text: value?.label ?? placeholder }}
      className={cn(
        'min-h-12 flex-row items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2',
        props.disabled && 'opacity-50',
        className,
      )}
      {...props}
    >
      <SelectValue placeholder={placeholder} />
      <Icon icon={ExpandIcon} size={20} ton="metinIkincil" />
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  children,
  portalHost,
  insets,
  sideOffset = 4,
  style,
  ...props
}: ComponentProps<typeof SelectPrimitive.Content> & { portalHost?: string }) {
  const mode = useReduceMotion() ? ReduceMotion.Always : ReduceMotion.System;
  const overlayInsets = useOverlayInsets();
  const { height } = useWindowDimensions();
  const free = insets ?? overlayInsets;
  const shadow = useRaisedShadow();
  return (
    <SelectPrimitive.Portal hostName={portalHost}>
      <FullWindowOverlay>
        <SelectPrimitive.Overlay style={StyleSheet.absoluteFill} asChild>
          <NativeOnlyAnimatedView
            as="Pressable"
            entering={FadeIn.duration(motion.orta).reduceMotion(mode)}
            exiting={FadeOut.duration(motion.hizli).reduceMotion(mode)}
          >
            <SelectPrimitive.Content
              className={cn('min-w-44 rounded-md border border-border bg-popover p-1', className)}
              sideOffset={sideOffset}
              insets={free}
              // A longer list is scrolled inside the room between the system bars and the tab bar.
              style={{
                maxHeight: height - (free.top ?? 0) - (free.bottom ?? 0),
                ...shadow,
                ...StyleSheet.flatten(style),
              }}
              {...props}
            >
              <ModalLayer>
                {(access) => (
                  <SelectPrimitive.Viewport>
                    <ScrollView style={{ flexGrow: 0 }} importantForAccessibility={access}>
                      {children}
                    </ScrollView>
                  </SelectPrimitive.Viewport>
                )}
              </ModalLayer>
            </SelectPrimitive.Content>
          </NativeOnlyAnimatedView>
        </SelectPrimitive.Overlay>
      </FullWindowOverlay>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({ children, ...props }: ThemedTextProps) {
  return (
    <SelectPrimitive.Label asChild>
      <Text rol="dipnot" ton="metinIkincil" className="px-2 py-2" {...props}>
        {children}
      </Text>
    </SelectPrimitive.Label>
  );
}

function SelectItem({
  className,
  ...props
}: Omit<ComponentProps<typeof SelectPrimitive.Item>, 'children'>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        'min-h-12 flex-row items-center gap-2 rounded-sm px-2 py-2 active:bg-accent',
        props.disabled && 'opacity-50',
        className,
      )}
      {...props}
    >
      <Text className="flex-1">{props.label}</Text>
      <View className="h-5 w-5 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Icon icon={CheckIcon} size={20} />
        </SelectPrimitive.ItemIndicator>
      </View>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: ComponentProps<typeof SelectPrimitive.Separator>) {
  return <SelectPrimitive.Separator className={cn('my-1 h-px bg-border', className)} {...props} />;
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  type Option,
};
