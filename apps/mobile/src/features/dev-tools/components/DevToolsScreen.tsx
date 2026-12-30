import { router, useTheme } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isFlagEnabled } from '@/lib/flags';
import { Button, ThemedText } from '@/lib/ui';

import { DEV_TOOLS_MARKER } from '../marker';
import { runModuleChecks, type ModuleCheck } from '../native-modules';
import type { CheckResult } from '../native-checks';
import { texts } from '../texts';
import { CheckRow } from './CheckRow';
import { FontSamples } from './FontSamples';
import { AnimationCheck, DragCheck, StyleCheck } from './InteractiveChecks';

const MODULE_ROWS: readonly (readonly [ModuleCheck, string])[] = [
  ['mmkv', 'MMKV'],
  ['sqlite', 'SQLite'],
  ['audio', 'expo-audio'],
  ['truesheet', 'TrueSheet'],
  ['updates', 'expo-updates'],
];

/** Throws while rendering: an error thrown in a press handler would not reach an error boundary. */
function ThrowButton() {
  const [broken, setBroken] = useState(false);
  if (broken) throw new Error('Deneme hatasi (gelistirici ekrani).');
  return (
    <View className="gap-1">
      <Button testID="hata-uret" label={texts.hataUret} onPress={() => setBroken(true)} />
      <ThemedText rol="aciklama">{texts.sentryNotu}</ThemedText>
    </View>
  );
}

/** ReactNode, so that the empty module of a public build (../empty.ts) has the same signature. */
export function DevToolsScreen(): ReactNode {
  const { colors } = useTheme();
  const [results, setResults] = useState<Partial<Record<ModuleCheck, CheckResult>>>({});

  useEffect(() => {
    let active = true;
    void runModuleChecks(texts.bos).then((value) => {
      if (active) setResults(value);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView testID="ekran-gelistirici" nativeID={DEV_TOOLS_MARKER}>
        <View className="gap-3 p-4">
          {isFlagEnabled('tasarimVitrini') ? (
            <Button
              testID="vitrin-ac"
              label={texts.vitrinAc}
              onPress={() => router.push('/ayarlar/gelistirici/vitrin')}
            />
          ) : null}
          <Button
            testID="veri-katmani-ac"
            label={texts.veriAc}
            onPress={() => router.push('/ayarlar/gelistirici/veri-katmani')}
          />
          <Button
            testID="cizim-sinamasi-ac"
            label={texts.cizimAc}
            onPress={() => router.push('/ayarlar/gelistirici/cizim-sinamasi')}
          />
          <Button
            testID="meal-secimi-ac"
            label={texts.mealAc}
            onPress={() => router.push('/ayarlar/gelistirici/meal-secimi')}
          />
          <Button
            testID="baglanti-olcumu-ac"
            label={texts.olcumAc}
            onPress={() => router.push('/ayarlar/gelistirici/baglanti-olcumu')}
          />
          <Button
            testID="mushaf-a-ac"
            label={texts.mushafAAc}
            onPress={() => router.push('/ayarlar/gelistirici/mushaf-a')}
          />
          <ThemedText rol="alt-baslik" accessibilityRole="header">
            {texts.moduller}
          </ThemedText>
          {MODULE_ROWS.map(([id, label]) => (
            <CheckRow key={id} id={id} label={label} result={results[id]} />
          ))}
          <AnimationCheck />
          <DragCheck />
          <StyleCheck />
          <ThrowButton />
          <FontSamples />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
// A string that survives minification, so that the bundle test can look for the component by name.
DevToolsScreen.displayName = 'DevToolsScreen';
