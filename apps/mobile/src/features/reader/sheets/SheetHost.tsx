// The one sheet of the reader (A24.5; Mobil ekranlar 4; K-29: TrueSheet). One at a time: another one takes its
// place. It is not modal, so that a change is seen behind it; it closes with "Kapat", by dragging it down and with the
// back key of Android, which the library listens to by itself. Its title and "Kapat" are the header of the sheet: they
// stay while the content scrolls below them.
import { TrueSheet, type SheetDetent } from '@lodev09/react-native-true-sheet';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { ScrollView, View, type ScrollViewInstance, type ViewStyle } from 'react-native';

import { t, type MessageKey } from '@/lib/i18n';
import { useReduceMotion } from '@/lib/motion';
import { useThemeTokens } from '@/lib/theme';
import { Button, ThemedText } from '@/lib/ui';

import { useReader, type ReaderSheet } from '../hooks/useReader';
import { SettingsSheet } from './SettingsSheet';
import { SourceSheet } from './SourceSheet';

interface Look {
  readonly name: MessageKey;
  /** Heights of the sheet: fractions of the screen, or that of its content. */
  readonly detents: SheetDetent[];
  readonly scrolls: boolean;
}

const SHEETS: Record<ReaderSheet, Look> = {
  ayarlar: { name: 'okuyucu.ayarlarAc', detents: [0.6, 0.9], scrolls: true },
  menu: { name: 'okuyucu.menu', detents: ['auto'], scrolls: false },
  kaynak: { name: 'okuyucu.kaynak', detents: [0.6, 0.9], scrolls: true },
};

/** The library asks for it where the content scrolls: it bounds the scroll view below the header. */
const fill: ViewStyle = { flex: 1 };

/** The actions of the page; the bookmark comes with A25. */
function Menu() {
  return (
    <Button
      testID="menu-kaynak"
      label={t('okuyucu.kaynak')}
      onPress={() => useReader.setState({ sheet: 'kaynak' })}
    />
  );
}

const closed = () => useReader.setState({ sheet: null });

export function SheetHost() {
  const sheet = useReader((state) => state.sheet);
  const tokens = useThemeTokens();
  const reduceMotion = useReduceMotion();
  const host = useRef<TrueSheet>(null);
  const scroller = useRef<ScrollViewInstance>(null);

  // Leaving the reader closes the sheet: it would stay over the next screen.
  useFocusEffect(
    useCallback(
      () => () => {
        void host.current?.dismiss(false);
        closed();
      },
      [],
    ),
  );

  if (sheet === null) return null;
  const { name, detents, scrolls } = SHEETS[sheet];
  const title = t(name);
  const header = (
    // With large letters "Kapat" takes the next line before a word of the title is cut.
    <View
      testID="alt-sayfa-baslik"
      className="flex-row flex-wrap items-center justify-end gap-2 px-4 pt-4"
    >
      <ThemedText rol="alt-baslik" accessibilityRole="header" className="shrink grow">
        {title}
      </ThemedText>
      <Button
        testID="alt-sayfa-kapat"
        variant="ghost"
        label={t('genel.kapat')}
        onPress={() => void host.current?.dismiss(!reduceMotion)}
      />
    </View>
  );
  const content = (
    <View testID={`alt-sayfa-${sheet}`} className="gap-4 p-4">
      {sheet === 'ayarlar' ? <SettingsSheet /> : sheet === 'menu' ? <Menu /> : <SourceSheet />}
    </View>
  );

  return (
    <TrueSheet
      ref={host}
      detents={detents}
      initialDetentIndex={0}
      initialDetentAnimated={!reduceMotion}
      dimmed={false}
      scrollableRef={scrolls ? scroller : undefined}
      backgroundColor={tokens.yuzeyUst}
      header={header}
      style={scrolls ? fill : undefined}
      accessibilityOptions={{ grabberLabel: t('altSayfa.tutamac'), paneTitle: title }}
      onDidDismiss={closed}
    >
      {scrolls ? (
        <ScrollView ref={scroller} testID="alt-sayfa-kaydirici" nestedScrollEnabled>
          {content}
        </ScrollView>
      ) : (
        content
      )}
    </TrueSheet>
  );
}
