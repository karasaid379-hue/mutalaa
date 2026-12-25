import { useQuery } from '@tanstack/react-query';
import { setStringAsync } from 'expo-clipboard';
import { useTheme } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDatabases } from '@/db/DbGate';
import { manifestUrl } from '@/lib/env';
import { isAppError } from '@/lib/errors';
import { useNetworkState } from '@/lib/network';
import { Button, ThemedText } from '@/lib/ui';
import { manifestQuery } from '@/packs/manifest';

import {
  checkRandomSource,
  deviceReport,
  networkText,
  readDataLayer,
  type DataLayerInfo,
} from '../data-layer';
import { DEVICE_CHECKS, runDeviceTest, type DeviceCheckResult } from '../device-test';
import type { CheckResult } from '../native-checks';
import { texts } from '../texts';
import { CheckRow } from './CheckRow';

const t = texts.veri;

/** One value; the row is read as one element. */
function InfoRow({ id, label, value }: { id: string; label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View
      testID={`veri-${id}`}
      accessible
      accessibilityLabel={`${label}: ${value}`}
      className="min-h-[48px] justify-center border-b py-1"
      style={{ borderColor: colors.border }}
    >
      <ThemedText>{label}</ThemedText>
      <ThemedText rol="aciklama">{value}</ThemedText>
    </View>
  );
}

/** A live region says nothing on iOS and seldom on Android when it is new on the screen (lib/ui/Snackbar.tsx). */
function announce(text: string): void {
  AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
}

function manifestProblem(error: Error): string {
  if (isAppError(error, 'offline')) return `${t.ulasilamadi} (${error.code})`;
  if (isAppError(error, 'http')) return `${t.sunucuHatasi} (http ${error.detail.status})`;
  if (isAppError(error, 'manifest_invalid')) return `${t.reddedildi} (${error.detail.reason})`;
  return error.message;
}

/** State of the last manifest. The stored copy was verified when it came; it never hides how the last request ended. */
function ManifestRow() {
  const { data, error, fetchStatus, refetch } = useQuery(manifestQuery);
  const kept = data ? `; ${t.sonGecerli}: ${data.generated_at}` : '';
  let result: CheckResult | undefined;
  if (manifestUrl === null) {
    result = { status: 'hata', detail: t.manifestAdresiYok };
  } else if (fetchStatus === 'paused') {
    result = { status: 'hata', detail: `${t.denetlenemedi}${kept}` };
  } else if (fetchStatus === 'idle' && error !== null) {
    result = { status: 'hata', detail: `${manifestProblem(error)}${kept}` };
  } else if (fetchStatus === 'idle' && data) {
    const core = data.packs.find((pack) => pack.pack_id === 'core');
    result = {
      status: 'tamam',
      detail: `${t.imzaGecerli}, ${data.signature.kid}, ${data.generated_at}, core ${core?.version ?? '-'}`,
    };
  }

  // Only a check that the button started is announced.
  const asked = useRef(false);
  const outcome = result ? `${t.manifest}: ${texts.durum[result.status]}, ${result.detail}` : null;
  useEffect(() => {
    if (!asked.current || outcome === null) return;
    asked.current = false;
    announce(outcome);
  }, [fetchStatus, outcome]);

  return (
    <>
      <CheckRow
        id="manifest"
        label={t.manifest}
        result={result}
        waiting={`${t.denetleniyor}${kept}`}
      />
      <Button
        testID="manifest-denetle"
        label={t.manifestDenetle}
        // A paused request goes on by itself when the network is back.
        disabled={manifestUrl === null || fetchStatus !== 'idle'}
        onPress={() => {
          asked.current = true;
          void refetch();
        }}
      />
    </>
  );
}

function NetworkRow() {
  return <InfoRow id="ag" label={t.ag} value={networkText(useNetworkState())} />;
}

/** "Sınama bitti: 7 tamam, 1 hata." */
function summary(results: readonly DeviceCheckResult[]): string {
  const passed = results.filter(({ status }) => status === 'tamam').length;
  return `${t.sinamaSonucu}: ${passed} ${texts.durum.tamam}, ${results.length - passed} ${texts.durum.hata}.`;
}

function DeviceTest({ info }: { info: DataLayerInfo }) {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<DeviceCheckResult[] | null>(null);
  const [copied, setCopied] = useState<'kopyalandi' | 'kopyalanamadi' | null>(null);

  const run = async () => {
    setRunning(true);
    setResults(null);
    setCopied(null);
    // runDeviceTest does not throw.
    const finished = await runDeviceTest(info.core?.version ?? '');
    setResults(finished);
    setRunning(false);
    announce(summary(finished));
  };
  const copy = async (report: string) => {
    const done = await setStringAsync(report).catch(() => false);
    const outcome = done ? 'kopyalandi' : 'kopyalanamadi';
    setCopied(outcome);
    announce(t[outcome]);
  };

  return (
    <View className="gap-3">
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {t.sinama}
      </ThemedText>
      <Button
        testID="sinama-calistir"
        label={t.sinamaCalistir}
        disabled={running}
        onPress={() => void run()}
      />
      <ThemedText testID="sinama-durumu">
        {running ? t.sinamaSuruyor : results ? summary(results) : t.sinamaBekliyor}
      </ThemedText>
      {DEVICE_CHECKS.map((id) => (
        <CheckRow
          key={id}
          id={id}
          label={t.denetim[id]}
          result={results?.find((result) => result.id === id)}
        />
      ))}
      {results ? (
        <Button
          testID="rapor-kopyala"
          label={t.raporKopyala}
          onPress={() => void copy(deviceReport(info, results))}
        />
      ) : null}
      {copied ? <ThemedText testID="rapor-durumu">{t[copied]}</ThemedText> : null}
    </View>
  );
}

/** State of the data layer and the device test of İ-32. */
export function DataLayerScreen(): ReactNode {
  const { colors } = useTheme();
  const databases = useDatabases();
  const [info, setInfo] = useState<DataLayerInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [random] = useState(checkRandomSource);

  useEffect(() => {
    let active = true;
    readDataLayer(databases).then(
      (value) => {
        if (active) setInfo(value);
      },
      (cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : String(cause));
      },
    );
    return () => {
      active = false;
    };
  }, [databases]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView testID="ekran-veri-katmani">
        <View className="gap-3 p-4">
          <ThemedText rol="baslik" accessibilityRole="header">
            {t.baslik}
          </ThemedText>
          {info?.fixture ? (
            <View
              testID="yer-tutucu-uyarisi"
              accessible
              accessibilityRole="alert"
              accessibilityLabel={t.yerTutucu}
              className="rounded-sm border border-input bg-muted p-3"
            >
              <ThemedText>{t.yerTutucu}</ThemedText>
            </View>
          ) : null}
          {error ? (
            <CheckRow id="veri" label={t.veritabani} result={{ status: 'hata', detail: error }} />
          ) : null}
          {info === null && error === null ? <ThemedText>{t.okunuyor}</ThemedText> : null}
          {info ? (
            <>
              <InfoRow
                id="core"
                label={t.core}
                value={
                  info.core
                    ? `${info.core.version}, ${info.core.source}, ${info.core.sha256.slice(0, 12)}`
                    : texts.bos
                }
              />
              <InfoRow
                id="core-zamani"
                label={t.coreZamani}
                value={info.core?.installedAt ?? texts.bos}
              />
              <InfoRow id="goc-user" label={t.gocUser} value={info.migrations.user} />
              <InfoRow id="goc-device" label={t.gocDevice} value={info.migrations.device} />
              <InfoRow id="sema" label={t.sema} value={String(info.attached)} />
            </>
          ) : null}
          <ManifestRow />
          <CheckRow id="rastgele" label={t.rastgele} result={random} />
          <NetworkRow />
          {info ? <DeviceTest info={info} /> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
// Looked for in the bundles by test/node/bundle.test.mjs.
DataLayerScreen.displayName = 'DataLayerScreen';
