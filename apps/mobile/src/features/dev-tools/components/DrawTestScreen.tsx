// "Çizim sınaması" (A24.0, İ-33): what the user has to look at on a phone before the Quran page of Mod C is written
// (K-57 item 9). The overview says what to do; `section` opens one of the two panels.
import { router } from 'expo-router';
import { useState, type ComponentType, type ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useThemeTokens } from '@/lib/theme';
import { Button, ThemedText } from '@/lib/ui';

import { canProve, deviceFacts } from '../device-facts';
import { texts } from '../texts';
import { DrawMatrixPanel } from './DrawMatrixPanel';
import { ScrollTrialPanel } from './ScrollTrialPanel';
import type { SheetKind, SheetProps } from './SheetContent';

const t = texts.cizim;

const SHEETS = Object.entries(t.altSayfaAc) as [SheetKind, string][];

/** Required when it is opened: a library that does not load then fails one button, not every screen of the app. */
/* eslint-disable @typescript-eslint/no-require-imports */
const LOADERS: Record<SheetKind, () => ComponentType<SheetProps>> = {
  gorhom: () => (require('./GorhomSheet') as typeof import('./GorhomSheet')).GorhomSheet,
  truesheet: () => (require('./NativeSheet') as typeof import('./NativeSheet')).NativeSheet,
};
/* eslint-enable @typescript-eslint/no-require-imports */

const openPanel = (bolum: string) =>
  router.push({ pathname: '/ayarlar/gelistirici/cizim-sinamasi', params: { bolum } });

function Heading({ children }: { children: string }) {
  return (
    <ThemedText rol="alt-baslik" accessibilityRole="header">
      {children}
    </ThemedText>
  );
}

function Device() {
  const facts = deviceFacts(useWindowDimensions());
  return (
    <View testID="cizim-cihaz" className="gap-1">
      <Heading>{t.cihaz}</Heading>
      {facts.map(([label, value]) => (
        <ThemedText key={label} rol="aciklama">{`${label}: ${value}`}</ThemedText>
      ))}
      <ThemedText rol="dipnot" ton="metinIkincil">
        {t.cihazNotu}
      </ThemedText>
      {canProve() ? null : (
        <View
          testID="cizim-uygun-degil"
          accessible
          accessibilityRole="alert"
          accessibilityLabel={t.uygunDegil}
          className="rounded-sm border border-input bg-muted p-3"
        >
          <ThemedText>{t.uygunDegil}</ThemedText>
        </View>
      )}
    </View>
  );
}

function Overview() {
  const [sheet, setSheet] = useState<{ Sheet: ComponentType<SheetProps> } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const openSheet = (kind: SheetKind) => {
    try {
      setSheet({ Sheet: LOADERS[kind]() });
      setProblem(null);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <>
      <ScrollView testID="ekran-cizim-sinamasi">
        <View className="gap-4 p-4">
          <ThemedText rol="baslik" accessibilityRole="header">
            {t.baslik}
          </ThemedText>
          <ThemedText>{t.amac}</ThemedText>
          <Device />
          <View testID="cizim-adimlar" className="gap-2">
            <Heading>{t.adimlarBaslik}</Heading>
            {t.adimlar.map((step, index) => (
              <ThemedText key={step}>{`${index + 1}. ${step}`}</ThemedText>
            ))}
          </View>
          <Button
            testID="harf-cizimi-ac"
            label={t.matrisAc}
            onPress={() => openPanel('harf-cizimi')}
          />
          <Button testID="kaydirma-ac" label={t.kaydirmaAc} onPress={() => openPanel('kaydirma')} />
          <View className="gap-2">
            <Heading>{t.altSayfa}</Heading>
            {t.altSayfaSorular.map((question) => (
              <ThemedText key={question} rol="aciklama">{`• ${question}`}</ThemedText>
            ))}
            {SHEETS.map(([kind, label]) => (
              <Button
                key={kind}
                testID={`alt-sayfa-ac-${kind}`}
                label={label}
                disabled={sheet !== null}
                onPress={() => openSheet(kind)}
              />
            ))}
            {problem ? (
              <ThemedText testID="alt-sayfa-hata">{`${t.altSayfaHata}: ${problem}`}</ThemedText>
            ) : null}
          </View>
        </View>
      </ScrollView>
      {/* After the scroll view and not in it: a sheet covers the screen. */}
      {sheet ? <sheet.Sheet onClose={() => setSheet(null)} /> : null}
    </>
  );
}

export function DrawTestScreen({ section }: { section?: string }): ReactNode {
  const tokens = useThemeTokens();
  return (
    // No bottom edge: the tab bar under this screen already keeps clear of the system bar.
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: tokens.yuzey }}
    >
      {section === 'harf-cizimi' ? (
        <DrawMatrixPanel />
      ) : section === 'kaydirma' ? (
        <ScrollTrialPanel />
      ) : (
        <Overview />
      )}
    </SafeAreaView>
  );
}
// Looked for in the bundles by test/node/bundle.test.mjs.
DrawTestScreen.displayName = 'DrawTestScreen';
