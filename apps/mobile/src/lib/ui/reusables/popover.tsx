// Adapted from React Native Reusables (kaynak.json).
import * as PopoverPrimitive from '@rn-primitives/popover';
import { motion } from '@mutalaa/ui-tokens/tokens';
import { Fragment, type ComponentProps } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { FullWindowOverlay as RNFullWindowOverlay } from 'react-native-screens';

import { t } from '../../i18n';
import { useReduceMotion } from '../../motion';
import { Icon } from '../Icon';
import { CloseIcon } from '../icons';
import { ModalLayer } from '../modal-layer';
import { useOverlayInsets, useRaisedShadow } from '../overlay';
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
  style,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content> & { portalHost?: string }) {
  const mode = useReduceMotion() ? ReduceMotion.Always : ReduceMotion.System;
  const overlayInsets = useOverlayInsets();
  const { height } = useWindowDimensions();
  const free = insets ?? overlayInsets;
  const shadow = useRaisedShadow();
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
              insets={free}
              className={cn('w-72 rounded-md border border-border bg-popover p-4', className)}
              // Longer content is scrolled inside the room between the system bars and the tab bar.
              style={{
                maxHeight: height - (free.top ?? 0) - (free.bottom ?? 0),
                ...shadow,
                ...StyleSheet.flatten(style),
              }}
              {...props}
            >
              <ModalLayer>
                {(access) => (
                  <>
                    <ScrollView
                      style={{ flexGrow: 0 }}
                      // Room for the close button.
                      contentContainerClassName="pr-9"
                      keyboardShouldPersistTaps="handled"
                      importantForAccessibility={access}
                    >
                      {children}
                    </ScrollView>
                    {/* A screen reader cannot reach the trigger behind the popover, so the way out is here. */}
                    <PopoverPrimitive.Close
                      accessibilityRole="button"
                      accessibilityLabel={t('genel.kapat')}
                      importantForAccessibility={access}
                      className="absolute right-0.5 top-0.5 min-h-12 min-w-12 items-center justify-center rounded-md bg-popover active:bg-accent"
                    >
                      <Icon icon={CloseIcon} size={20} />
                    </PopoverPrimitive.Close>
                  </>
                )}
              </ModalLayer>
            </PopoverPrimitive.Content>
          </NativeOnlyAnimatedView>
        </PopoverPrimitive.Overlay>
      </FullWindowOverlay>
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverClose, PopoverContent, PopoverTrigger };
