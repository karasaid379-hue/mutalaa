// TrueSheet in Jest (jest.config.js): the native module is not there. The sheet draws its content, keeps the props it
// was given and dismisses at once, as the library does after its animation.
import type { TrueSheetProps } from '@lodev09/react-native-true-sheet';
import { useImperativeHandle, type Ref } from 'react';
import { View } from 'react-native';

export const sheetCalls: { dismiss: boolean[] } = { dismiss: [] };

export function TrueSheet({ ref, children, ...props }: TrueSheetProps & { ref?: Ref<unknown> }) {
  useImperativeHandle(ref, () => ({
    dismiss: async (animated = true) => {
      sheetCalls.dismiss.push(animated);
      props.onDidDismiss?.({} as never);
    },
  }));
  return (
    <View testID="true-sheet" {...({ sheet: props } as object)}>
      {children}
    </View>
  );
}
