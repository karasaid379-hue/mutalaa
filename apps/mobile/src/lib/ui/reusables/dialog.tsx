// Adapted from React Native Reusables (kaynak.json).
import * as DialogPrimitive from '@rn-primitives/dialog';
import { motion } from '@mutalaa/ui-tokens/tokens';
import { Fragment, type ComponentProps } from 'react';
import { Platform, ScrollView, View, type ViewProps } from 'react-native';
import { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay as RNFullWindowOverlay } from 'react-native-screens';

import { t } from '../../i18n';
import { useReduceMotion } from '../../motion';
import { Icon } from '../Icon';
import { CloseIcon } from '../icons';
import { ModalLayer } from '../modal-layer';
import type { ThemedTextProps } from '../ThemedText';
import { NativeOnlyAnimatedView } from './native-only-animated-view';
import { Text } from './text';
import { cn } from './utils';

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;

// On iOS a portal would be drawn under a native modal screen without it.
const FullWindowOverlay = Platform.OS === 'ios' ? RNFullWindowOverlay : Fragment;

/** A dialog is at most this wide, in dp. */
const MAX_WIDTH = 480;
/** Free space around a dialog, in dp, besides the system bars. */
const MARGIN = 16;

function DialogContent({
  className,
  portalHost,
  children,
  style,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & { portalHost?: string }) {
  const mode = useReduceMotion() ? ReduceMotion.Always : ReduceMotion.System;
  const insets = useSafeAreaInsets();
  return (
    <DialogPrimitive.Portal hostName={portalHost}>
      <FullWindowOverlay>
        <DialogPrimitive.Overlay asChild>
          <NativeOnlyAnimatedView
            as="Pressable"
            className="absolute bottom-0 left-0 right-0 top-0 items-center justify-center bg-perde px-4"
            style={{ paddingTop: insets.top + MARGIN, paddingBottom: insets.bottom + MARGIN }}
            entering={FadeIn.duration(motion.orta).reduceMotion(mode)}
            exiting={FadeOut.duration(motion.hizli).reduceMotion(mode)}
          >
            <DialogPrimitive.Content
              className={cn('w-full rounded-lg border border-border bg-popover p-6', className)}
              // As high as the screen lets it be; what does not fit is scrolled, as at a large font scale.
              style={[{ maxWidth: MAX_WIDTH, maxHeight: '100%' }, style]}
              {...props}
            >
              <ModalLayer>
                {(access) => (
                  <>
                    <ScrollView
                      style={{ flexGrow: 0 }}
                      contentContainerClassName="gap-4"
                      keyboardShouldPersistTaps="handled"
                      importantForAccessibility={access}
                    >
                      {children}
                    </ScrollView>
                    <DialogPrimitive.Close
                      accessibilityRole="button"
                      accessibilityLabel={t('genel.kapat')}
                      importantForAccessibility={access}
                      // Its own fill: scrolled text passes under it.
                      className="absolute right-1 top-1 min-h-12 min-w-12 items-center justify-center rounded-md bg-popover active:bg-accent"
                    >
                      <Icon icon={CloseIcon} size={20} />
                    </DialogPrimitive.Close>
                  </>
                )}
              </ModalLayer>
            </DialogPrimitive.Content>
          </NativeOnlyAnimatedView>
        </DialogPrimitive.Overlay>
      </FullWindowOverlay>
    </DialogPrimitive.Portal>
  );
}

function DialogHeader({ className, ...props }: ViewProps) {
  // The right padding keeps the title clear of the close button.
  return <View className={cn('gap-2 pr-10', className)} {...props} />;
}

function DialogFooter({ className, ...props }: ViewProps) {
  return <View className={cn('flex-col-reverse gap-2', className)} {...props} />;
}

function DialogTitle(props: ThemedTextProps) {
  return <Text rol="alt-baslik" role="heading" {...props} />;
}

function DialogDescription(props: ThemedTextProps) {
  return <Text rol="aciklama" ton="metinIkincil" {...props} />;
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
};
