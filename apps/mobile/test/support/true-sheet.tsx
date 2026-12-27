// TrueSheet in Jest (jest.config.js): the native module is not there. The sheet draws its header and its content, keeps
// the other props it was given and dismisses at once, as the library does after its animation.
import type { TrueSheetProps } from '@lodev09/react-native-true-sheet';
import { createElement, isValidElement, useImperativeHandle, type Ref } from 'react';
import { View } from 'react-native';

export const sheetCalls: { dismiss: boolean[] } = { dismiss: [] };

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
  }));
  return (
    <View testID="true-sheet" {...({ sheet: props } as object)}>
      {header === undefined || isValidElement(header) ? header : createElement(header)}
      {children}
    </View>
  );
}
