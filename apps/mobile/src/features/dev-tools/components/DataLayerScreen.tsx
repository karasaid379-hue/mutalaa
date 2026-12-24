import { useQuery } from '@tanstack/react-query';
import { setStringAsync } from 'expo-clipboard';
import { useTheme } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDatabases } from '@/db/DbGate';
import { manifestUrl } from '@/lib/env';
import { isAppError } from '@/lib/errors';
import { isOnline, useNetworkState } from '@/lib/network';
import { Button, ThemedText } from '@/lib/ui';
import { manifestQuery } from '@/packs/manifest';

import {
  checkRandomSource,
  deviceReport,
  networkDetail,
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

/** Signature state of the last manifest. The stored copy was verified when it came. */
function ManifestRow() {
  const { data, error, fetchStatus, refetch } = useQuery(manifestQuery);
  let result: CheckResult | undefined;
  if (manifestUrl === null) {
    result = { status: 'hata', detail: t.manifestAdresiYok };
  } else if (error !== null && fetchStatus !== 'fetching') {
    const reason = isAppError(error, 'manifest_invalid') ? ` (${error.detail.reason})` : '';
    const kept = data ? `; ${t.sonGecerli}: ${data.generated_at}` : '';
    result = { status: 'hata', detail: `${error.message}${reason}${kept}` };
  } else if (data) {
    const core = data.packs.find((pack) => pack.pack_id === 'core');
    result = {
      status: 'tamam',
      detail: `${data.signature.kid}, ${data.generated_at}, core ${core?.version ?? '-'}`,
    };
  } else if (fetchStatus === 'paused') {
    result = { status: 'hata', detail: t.cevrimdisi };
  }
  return (
    <>
      <CheckRow id="manifest" label={t.manifest} result={result} />
      <Button
        testID="manifest-denetle"
        label={t.manifestDenetle}
        disabled={manifestUrl === null || fetchStatus === 'fetching'}
        onPress={() => void refetch()}
      />
    </>
  );
}

function NetworkRow() {
  const state = useNetworkState();
  const label = isOnline(state) ? t.cevrimici : t.cevrimdisi;
  return <InfoRow id="ag" label={t.ag} value={`${label}; ${networkDetail(state)}`} />;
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
    setResults(await runDeviceTest(info.core?.version ?? ''));
    setRunning(false);
  };
  const copy = async (report: string) => {
    const done = await setStringAsync(report).catch(() => false);
    setCopied(done ? 'kopyalandi' : 'kopyalanamadi');
  };

  const passed = results?.filter(({ status }) => status === 'tamam').length ?? 0;
  const status = running
    ? t.sinamaSuruyor
    : results
      ? `${t.sinamaSonucu}: ${passed}/${DEVICE_CHECKS.length} ${texts.durum.tamam}`
      : t.sinamaBekliyor;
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
      <ThemedText testID="sinama-durumu" accessibilityLiveRegion="polite">
        {status}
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
      {copied ? (
        <ThemedText testID="rapor-durumu" accessibilityLiveRegion="polite">
          {t[copied]}
        </ThemedText>
      ) : null}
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
          <ThemedText rol="alt-baslik" accessibilityRole="header">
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
            <CheckRow id="veri" label={t.baslik} result={{ status: 'hata', detail: error }} />
          ) : null}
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
