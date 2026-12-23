// The design showcase (A22.5; Tasarım sistemi 11): colours, type roles and components, under the theme, size and
// motion chosen here or by the route parameters.
import { themes, typography, type ThemeName, type TypeRole } from '@mutalaa/ui-tokens/tokens';
import { isLoaded } from 'expo-font';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NO_PREVIEW, usePreview } from '@/lib/preview';
import { useTheme, useThemeTokens } from '@/lib/theme';
import { textStyle, ThemedText } from '@/lib/ui';
import { Switch } from '@/lib/ui/reusables/switch';
import { Text } from '@/lib/ui/reusables/text';
import { ToggleGroup, ToggleGroupItem } from '@/lib/ui/reusables/toggle-group';

import { SHOWCASE_MARKER } from '../marker';
import {
  parseParams,
  readingStep,
  SIZES,
  simulatedScale,
  type RouteParams,
  type SectionId,
  type Size,
} from '../params';
import { texts } from '../texts';
import { ColorSection } from './ColorSection';
import { ComponentSection } from './ComponentSection';
import { MotifSection } from './MotifSection';
import { ReaderSection, type Direction } from './ReaderSection';
import { TypeSection } from './TypeSection';

const SIZE_LABELS: Record<Size, string> = {
  varsayilan: texts.denetim.varsayilan,
  '8': texts.denetim.kademe8,
  '200': texts.denetim.yuzde200,
};

/** The embedded faces the type roles draw with; the ready mark waits for them. */
const FACES = [
  ...new Set((Object.keys(typography) as TypeRole[]).map((role) => textStyle(role).fontFamily)),
];

/** A labelled row of choices; one is always chosen. */
function Choice<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <View className="gap-1">
      <ThemedText rol="dipnot" ton="metinIkincil">
        {label}
      </ThemedText>
      <ToggleGroup
        type="single"
        variant="outline"
        value={value}
        onValueChange={(next) => {
          // Pressing the chosen item again would leave nothing chosen.
          if (next) onChange(next as T);
        }}
      >
        {options.map(([option, text], index) => (
          <ToggleGroupItem
            key={option}
            testID={`${id}-${option}`}
            value={option}
            isFirst={index === 0}
            isLast={index === options.length - 1}
          >
            <Text>{text}</Text>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </View>
  );
}

function Toggle({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <View className="flex-row items-center justify-between">
      <ThemedText rol="aciklama" className="flex-1">
        {label}
      </ThemedText>
      <Switch testID={id} accessibilityLabel={label} checked={checked} onCheckedChange={onChange} />
    </View>
  );
}

export function VitrinScreen({ params }: { params: RouteParams }): ReactNode {
  const initial = parseParams(params);
  const [chosenTheme, setTheme] = useState<ThemeName | null>(initial.theme);
  const [size, setSize] = useState<Size>(initial.size);
  const [reduceMotion, setReduceMotion] = useState(initial.reduceMotion);
  const [direction, setDirection] = useState<Direction>('saga');
  const [targets, setTargets] = useState(initial.targets);
  const [laidOut, setLaidOut] = useState(false);

  // The preview holds only while the showcase is the screen in front.
  useFocusEffect(
    useCallback(() => {
      usePreview.setState({ theme: chosenTheme, reduceMotion, textScale: simulatedScale(size) });
      return () => usePreview.setState(NO_PREVIEW);
    }, [chosenTheme, reduceMotion, size]),
  );

  const theme = useTheme();
  const tokens = useThemeTokens();
  const step = readingStep(size);
  const show = (section: SectionId) => initial.section === null || initial.section === section;
  // The screenshot script waits for this mark: the screen is laid out and the faces are there.
  const ready = `vitrin-hazir-${theme}-${size}`;
  // It scrolls until it sees this one, which is under the last section.
  const end = `vitrin-son-${theme}-${size}`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.yuzey }}>
      {laidOut && FACES.every((face) => isLoaded(face)) ? (
        // Outside the scroll view, so that it is on the screen whatever is scrolled.
        <View testID={ready} accessible accessibilityLabel={ready} className="h-0.5 w-0.5" />
      ) : null}
      <ScrollView testID="ekran-vitrin" nativeID={SHOWCASE_MARKER}>
        <View className="gap-6 p-4" onLayout={() => setLaidOut(true)}>
          <ThemedText rol="baslik-buyuk" accessibilityRole="header">
            {texts.baslik}
          </ThemedText>
          {initial.controls ? (
            <View className="gap-3">
              <Choice
                id="tema"
                label={texts.denetim.tema}
                value={theme}
                options={themes.map((name) => [name, texts.temalar[name]] as const)}
                onChange={setTheme}
              />
              <Choice
                id="boyut"
                label={texts.denetim.boyut}
                value={size}
                options={SIZES.map((name) => [name, SIZE_LABELS[name]] as const)}
                onChange={setSize}
              />
              <Choice
                id="yon"
                label={texts.denetim.yon}
                value={direction}
                options={[
                  ['saga', texts.denetim.saga],
                  ['sola', texts.denetim.sola],
                ]}
                onChange={setDirection}
              />
              <Toggle
                id="hareket"
                label={texts.denetim.hareket}
                checked={reduceMotion}
                onChange={setReduceMotion}
              />
              <Toggle
                id="hedefler"
                label={texts.denetim.hedefler}
                checked={targets}
                onChange={setTargets}
              />
            </View>
          ) : null}
          {show('renkler') ? <ColorSection /> : null}
          {show('tipografi') ? <TypeSection step={step} /> : null}
          {show('okuyucu') ? <ReaderSection direction={direction} targets={targets} /> : null}
          {show('bilesenler') ? <ComponentSection targets={targets} /> : null}
          {show('motifler') ? <MotifSection /> : null}
          <View testID={end} accessible accessibilityLabel={end} className="h-0.5 w-0.5" />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
// A string that survives minification, so that the bundle test can look for the component by name.
VitrinScreen.displayName = 'VitrinScreen';
