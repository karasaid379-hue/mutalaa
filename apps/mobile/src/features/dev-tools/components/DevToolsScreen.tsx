import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/lib/i18n';
import { Button } from '@/lib/ui';

import { DEV_TOOLS_MARKER } from '../marker';
import { runModuleChecks, type ModuleCheck } from '../native-modules';
import type { CheckResult } from '../native-checks';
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
      <Button
        testID="hata-uret"
        label={t('gelistirici.hataUret')}
        onPress={() => setBroken(true)}
      />
      <Text className="text-sm">{t('gelistirici.sentryNotu')}</Text>
    </View>
  );
}

/** ReactNode, so that the empty module of a public build (../empty.ts) has the same signature. */
export function DevToolsScreen(): ReactNode {
  const [results, setResults] = useState<Partial<Record<ModuleCheck, CheckResult>>>({});

  useEffect(() => {
    let active = true;
    void runModuleChecks(t('gelistirici.bos')).then((value) => {
      if (active) setResults(value);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView testID="ekran-gelistirici" nativeID={DEV_TOOLS_MARKER}>
        <View className="gap-3 p-4">
          <Text accessibilityRole="header" className="text-lg">
            {t('gelistirici.moduller')}
          </Text>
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
