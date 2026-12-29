// TrueSheet in Jest (jest.config.js): the native module is not there. The sheet draws its header and its content, keeps
// the other props it was given, and dismisses and resizes at once, as the library does after its animation. While it is
// there it listens to the back key of Android and closes with it, as the library does once it has been presented.
import type { TrueSheetProps } from '@lodev09/react-native-true-sheet';
import { createElement, isValidElement, useEffect, useImperativeHandle, type Ref } from 'react';
import { BackHandler, View } from 'react-native';

export const sheetCalls: { dismiss: boolean[]; resize: number[] } = { dismiss: [], resize: [] };

export function TrueSheet({
  ref,
  children,
  header,
  ...props
}: TrueSheetProps & { ref?: Ref<unknown> }) {
  useImperativeHandle(ref, () => ({
    dismiss: async (animated = true) => {
      sheetCalls.dismiss.push(animated);
      props.onDidDismiss?.({} as never);
    },
    // As the library: the new height is reported like one the user dragged to.
    resize: async (index: number) => {
      sheetCalls.resize.push(index);
      props.onDetentChange?.({ nativeEvent: { index, position: 0, detent: 0 } } as never);
    },
  }));
  const { onDidDismiss } = props;
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onDidDismiss?.({} as never);
      return true;
    });
    return () => subscription.remove();
  }, [onDidDismiss]);
  return (
    <View testID="true-sheet" {...({ sheet: props } as object)}>
      {header === undefined || isValidElement(header) ? header : createElement(header)}
      {children}
    </View>
  );
}
