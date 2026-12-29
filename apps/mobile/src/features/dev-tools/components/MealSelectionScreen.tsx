// Trial of the system's own text selection for the meal (A25.1; K-58 item 3), for İ-35 on an Android phone. Two settings
// of a TextInput stand one below the other; which of them selects, keeps its text and keeps the keyboard down is seen
// on the device only. contextMenuHidden is not set: on Android it takes the selection away with the menu.
import { useTheme } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useThemeTokens } from '@/lib/theme';
import { Button, textStyle, ThemedText } from '@/lib/ui';

import { readSelection, type Position, type Selection } from '../meal-selection';
import { texts } from '../texts';

const t = texts.meal;

const VARIANTS = [
  { id: 'salt-okunur', title: t.saltOkunur, input: { editable: false } },
  { id: 'klavyesiz', title: t.klavyesiz, input: { editable: true, showSoftInputOnFocus: false } },
] as const;

const ignore = () => {};
const dp = (value: number | null) =>
  value === null ? t.olculmedi : t.dp.replace('{n}', String(Math.round(value * 10) / 10));
const at = (position: Position) => (typeof position === 'number' ? String(position) : t[position]);

interface VariantProps {
  id: string;
  title: string;
  input: Pick<TextInputProps, 'editable' | 'showSoftInputOnFocus'>;
}

function Variant({ id, title, input }: VariantProps) {
  const tokens = useThemeTokens();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [events, setEvents] = useState(0);
  const [focused, setFocused] = useState(false);
  const [changes, setChanges] = useState(0);
  const [taps, setTaps] = useState(0);
  const [inputHeight, setInputHeight] = useState<number | null>(null);
  const [twinHeight, setTwinHeight] = useState<number | null>(null);
  const [lines, setLines] = useState<number | null>(null);
  const [shown, setShown] = useState(false);

  const name = (part: string) => `meal-secimi-${id}-${part}`;
  const row = (part: string, label: string, value: string | number) => (
    <ThemedText testID={name(part)} rol="aciklama">
      {`${label}: ${value}`}
    </ThemedText>
  );

  const reading = selection === null ? null : readSelection(t.metin, selection);
  const words = reading?.words;

  return (
    <View className="gap-2">
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {title}
      </ThemedText>
      {/* Around the text as the pane of the reader is, whose short tap brings the bars (PaneScroller). */}
      <Pressable
        testID={name('ust')}
        accessible={false}
        importantForAccessibility="no"
        focusable={false}
        android_disableSound
        onPress={() => setTaps((count) => count + 1)}
        onLongPress={ignore}
      >
        <View className="rounded-md border border-input p-3">
          <View>
            {/* No accessibility label: a screen reader is to read the text itself, as it would read the meal. */}
            <TextInput
              {...input}
              testID={name('alan')}
              multiline
              scrollEnabled={false}
              value={t.metin}
              autoCorrect={false}
              spellCheck={false}
              // The twin breaks its lines the same way.
              textBreakStrategy="highQuality"
              underlineColorAndroid="transparent"
              onSelectionChange={({ nativeEvent }) => {
                const { start, end } = nativeEvent.selection;
                setSelection({ start, end });
                setEvents((count) => count + 1);
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChangeText={() => setChanges((count) => count + 1)}
              onLayout={({ nativeEvent }) => setInputHeight(nativeEvent.layout.height)}
              style={[
                textStyle('okuma-tr'),
                { color: tokens.metin, padding: 0, textAlignVertical: 'top' },
              ]}
            />
            {/* The twin gives the lines, which a TextInput does not. It lies over the input, takes no touch and is
                not read; "İkizi üste çiz" shows where its lines break differently. */}
            <View
              testID={name('ikiz-kap')}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                pointerEvents: 'none',
                opacity: shown ? 1 : 0,
              }}
            >
              <ThemedText
                testID={name('ikiz')}
                rol="okuma-tr"
                ton={shown ? 'isaret' : 'metin'}
                textBreakStrategy="highQuality"
                onLayout={({ nativeEvent }) => setTwinHeight(nativeEvent.layout.height)}
                onTextLayout={({ nativeEvent }) => setLines(nativeEvent.lines.length)}
              >
                {t.metin}
              </ThemedText>
            </View>
          </View>
        </View>
      </Pressable>
      <Button
        testID={name('ikiz-goster')}
        label={shown ? t.ikiziGizle : t.ikiziCiz}
        onPress={() => setShown((value) => !value)}
      />
      {row('odak', t.odak, focused ? t.var : t.yok)}
      {row('olay', t.olay, events)}
      {row('ham', t.ham, selection === null ? t.olayYok : `${selection.start}–${selection.end}`)}
      {row(
        'kod-noktasi',
        t.kodNoktasi,
        reading === null ? t.olayYok : `${at(reading.from)}–${at(reading.to)}`,
      )}
      {row(
        'aralik',
        t.aralik,
        words === undefined
          ? t.olayYok
          : typeof words === 'string'
            ? t[words]
            : `${words.start}–${words.end}`,
      )}
      {row('metin', t.araliginMetni, typeof words === 'object' ? words.text : t.yok)}
      {row('degisim', t.degisim, changes)}
      {row('dokunus', t.dokunus, taps)}
      {row('yukseklik', t.alanYuksekligi, dp(inputHeight))}
      {row('ikiz-yukseklik', t.ikizYuksekligi, dp(twinHeight))}
      {row('satir', t.ikizSatirlari, lines ?? t.olculmedi)}
    </View>
  );
}

/** ReactNode, so that the empty module of a public build (../empty.ts) has the same signature. */
export function MealSelectionScreen(): ReactNode {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView testID="ekran-meal-secimi">
        <View className="gap-6 p-4">
          <View className="gap-2">
            <ThemedText rol="alt-baslik" accessibilityRole="header">
              {t.baslik}
            </ThemedText>
            <ThemedText rol="aciklama">{t.amac}</ThemedText>
          </View>
          {VARIANTS.map((variant) => (
            <Variant key={variant.id} {...variant} />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
// A string that survives minification, so that the bundle test can look for the component by name.
MealSelectionScreen.displayName = 'MealSelectionScreen';
