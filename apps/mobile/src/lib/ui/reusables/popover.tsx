// Adapted from React Native Reusables (kaynak.json).
import * as PopoverPrimitive from '@rn-primitives/popover';
import { motion } from '@mutalaa/ui-tokens/tokens';
import { Fragment, type ComponentProps } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { FullWindowOverlay as RNFullWindowOverlay } from 'react-native-screens';

import { useReduceMotion } from '../../motion';
import { ModalLayer } from '../modal-layer';
import { useOverlayInsets } from '../overlay';
import { NativeOnlyAnimatedView } from './native-only-animated-view';
import { cn } from './utils';

const Popover = PopoverPrimitive.Root;
const PopoverTrigger = PopoverPrimitive.Trigger;
const PopoverClose = PopoverPrimitive.Close;

const FullWindowOverlay = Platform.OS === 'ios' ? RNFullWindowOverlay : Fragment;

function PopoverContent({
  className,
  align = 'center',
  sideOffset = 4,
  portalHost,
  insets,
  children,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content> & { portalHost?: string }) {
  const mode = useReduceMotion() ? ReduceMotion.Always : ReduceMotion.System;
  const overlayInsets = useOverlayInsets();
  return (
    <PopoverPrimitive.Portal hostName={portalHost}>
      <FullWindowOverlay>
        <PopoverPrimitive.Overlay style={StyleSheet.absoluteFill} asChild>
          <NativeOnlyAnimatedView
            as="Pressable"
            entering={FadeIn.duration(motion.orta).reduceMotion(mode)}
            exiting={FadeOut.duration(motion.hizli).reduceMotion(mode)}
          >
            <PopoverPrimitive.Content
              align={align}
              sideOffset={sideOffset}
              insets={insets ?? overlayInsets}
              className={cn('w-72 rounded-md border border-border bg-popover p-4', className)}
              {...props}
            >
              <ModalLayer />
              {children}
            </PopoverPrimitive.Content>
          </NativeOnlyAnimatedView>
        </PopoverPrimitive.Overlay>
      </FullWindowOverlay>
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverClose, PopoverContent, PopoverTrigger };
