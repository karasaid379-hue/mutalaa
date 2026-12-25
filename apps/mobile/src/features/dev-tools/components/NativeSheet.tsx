// TrueSheet: the sheet of the platform. It needs no provider and closes on the back key by itself.
import { TrueSheet } from '@lodev09/react-native-true-sheet';
import { useRef } from 'react';
import { ScrollView, TextInput, type ScrollViewInstance } from 'react-native';

import { useThemeTokens } from '@/lib/theme';

import { texts } from '../texts';
import { SheetContent, type SheetProps } from './SheetContent';

export function NativeSheet({ onClose }: SheetProps) {
  const tokens = useThemeTokens();
  const sheet = useRef<TrueSheet>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  return (
    <TrueSheet
      ref={sheet}
      detents={[0.5, 0.9]}
      initialDetentIndex={0}
      scrollableRef={scroller}
      backgroundColor={tokens.yuzeyUst}
      accessibilityOptions={{
        grabberLabel: texts.cizim.tutamac,
        paneTitle: texts.cizim.altSayfaAc.truesheet,
      }}
      onDidDismiss={onClose}
    >
      <ScrollView ref={scroller} nestedScrollEnabled>
        <SheetContent
          kind="truesheet"
          Input={TextInput}
          onClose={() => void sheet.current?.dismiss()}
        />
      </ScrollView>
    </TrueSheet>
  );
}
