// The one sheet of the reader (A24.5; Mobil ekranlar 4; K-29: TrueSheet). One at a time: another one takes its
// place. It is not modal, so that a change is seen behind it; it closes with "Kapat", by dragging it down and with the
// back key of Android, which the library listens to by itself. Its title and "Kapat" are the header of the sheet: they
// stay while the content scrolls below them.
import {
  TrueSheet,
  type DetentChangeEvent,
  type SheetDetent,
} from '@lodev09/react-native-true-sheet';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { ScrollView, View, type ScrollViewInstance, type ViewStyle } from 'react-native';

import { showsPanel } from '@/features/crossref';
import { t, type MessageKey } from '@/lib/i18n';
import { useReduceMotion } from '@/lib/motion';
import { useThemeTokens } from '@/lib/theme';
import { Button, ThemedText } from '@/lib/ui';

import { useReader, type ReaderSheet } from '../hooks/useReader';
import { SettingsSheet } from './SettingsSheet';
import { SourceSheet } from './SourceSheet';
import { WordSheet } from './WordSheet';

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
  // The card at the small height, the panel of links at the large one (K-58 item 5).
  kelime: { name: 'kelime.baslik', detents: [0.4, 0.9], scrolls: true },
};

/** The library asks for it where the content scrolls: it bounds the scroll view below the header. */
const fill: ViewStyle = { flex: 1 };

/** The actions of the page; the bookmark comes with A30. */
function Menu() {
  return (
    <Button
      testID="menu-kaynak"
      label={t('okuyucu.kaynak')}
      onPress={() => useReader.setState({ sheet: 'kaynak' })}
    />
  );
}

// What was open in the sheet goes with it (K-58 item 5).
const closed = () => useReader.setState({ sheet: null, study: null });

/** The height the user dragged the sheet to decides between the card and the panel. */
const dragged = ({ nativeEvent }: DetentChangeEvent) =>
  useReader.setState(({ sheet, study }) =>
    sheet === 'kelime' && study !== null
      ? { study: { ...study, expanded: nativeEvent.index === 1 } }
      : {},
  );

export function SheetHost() {
  const sheet = useReader((state) => state.sheet);
  const study = useReader((state) => state.study);
  const tokens = useThemeTokens();
  const reduceMotion = useReduceMotion();
  const host = useRef<TrueSheet>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  /** The height the sheet is at, and the sheet of the last render. */
  const detent = useRef(0);
  const drawn = useRef<ReaderSheet | null>(null);
  const large = sheet === 'kelime' && study?.expanded === true ? 1 : 0;

  // The sheet follows what it shows: "Bu kelime nerede geçiyor?" grows it, a new word makes it small again. A sheet
  // that is just presented starts at the right height by itself; the height that another sheet was dragged to stays
  // until then.
  useEffect(() => {
    const before = drawn.current;
    drawn.current = sheet;
    if (before !== null) {
      if (sheet !== 'kelime') return;
      if (detent.current !== large) void host.current?.resize(large);
    }
    detent.current = large;
  }, [large, sheet]);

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
  const panel = sheet === 'kelime' && study !== null && showsPanel(study);
  const title = t(panel ? 'baglanti.baslik' : name);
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
      {sheet === 'ayarlar' ? (
        <SettingsSheet />
      ) : sheet === 'menu' ? (
        <Menu />
      ) : sheet === 'kaynak' ? (
        <SourceSheet />
      ) : (
        <WordSheet onClose={() => void host.current?.dismiss(!reduceMotion)} />
      )}
    </View>
  );

  return (
    <TrueSheet
      ref={host}
      detents={detents}
      initialDetentIndex={large}
      onDetentChange={(event) => {
        detent.current = event.nativeEvent.index;
        dragged(event);
      }}
      initialDetentAnimated={!reduceMotion}
      dimmed={false}
      scrollableRef={scrolls ? scroller : undefined}
      backgroundColor={tokens.yuzeyUst}
      header={header}
      style={scrolls ? fill : undefined}
      accessibilityOptions={{
        grabberLabel: t('altSayfa.tutamac'),
        paneTitle: title,
        expandActionLabel: t('altSayfa.genislet'),
        collapseActionLabel: t('altSayfa.daralt'),
        expandedValue: t('altSayfa.buyuk'),
        collapsedValue: t('altSayfa.kucuk'),
        detentValue: t('altSayfa.ara'),
      }}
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
