// @gorhom/bottom-sheet: JavaScript on Gesture Handler and Reanimated. It needs GestureHandlerRootView (the root layout
// has it) and BottomSheetModalProvider, which draws the sheets inside its own parent: here that is the screen, so the
// tab bar stays above. The library does not listen to the back key.
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetModalProvider,
  BottomSheetScrollView,
  BottomSheetTextInput,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useCallback, useEffect, useRef, type ComponentType } from 'react';
import { BackHandler, type TextInputProps } from 'react-native';

import { useThemeTokens } from '@/lib/theme';

import { texts } from '../texts';
import { SheetContent, type SheetProps } from './SheetContent';

const SNAP_POINTS = ['50%', '90%'];

function Backdrop(props: BottomSheetBackdropProps) {
  return (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      accessibilityLabel={texts.cizim.kapat}
      accessibilityHint={null}
    />
  );
}

export function GorhomSheet({ onClose }: SheetProps) {
  const tokens = useThemeTokens();
  const sheet = useRef<BottomSheetModal>(null);
  const dismiss = useCallback(() => sheet.current?.dismiss(), []);

  useEffect(() => {
    sheet.current?.present();
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => back.remove();
  }, [dismiss]);

  return (
    <BottomSheetModalProvider>
      <BottomSheetModal
        ref={sheet}
        // One element by default, and then a screen reader cannot reach what is in the sheet.
        accessible={false}
        snapPoints={SNAP_POINTS}
        enableDynamicSizing={false}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        // Edge to edge, Android does not shrink the window for the keyboard. With `adjustResize` the library waits for
        // that and leaves the sheet where it is, under the keyboard (İ-33); with `adjustPan` it moves the sheet itself.
        android_keyboardInputMode="adjustPan"
        backdropComponent={Backdrop}
        backgroundStyle={{ backgroundColor: tokens.yuzeyUst }}
        handleIndicatorStyle={{ backgroundColor: tokens.metinIkincil }}
        onDismiss={onClose}
      >
        <BottomSheetScrollView>
          <SheetContent
            kind="gorhom"
            Input={BottomSheetTextInput as ComponentType<TextInputProps>}
            onClose={dismiss}
          />
        </BottomSheetScrollView>
      </BottomSheetModal>
    </BottomSheetModalProvider>
  );
}
