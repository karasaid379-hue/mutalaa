// A `core` without a complete page map (K-57 item 4): the mushaf form closes with an explanation. The reader chooses
// the ayah by ayah form; nothing changes by itself, and the reading position stays.
import { useSettings } from '@/features/settings';
import { t } from '@/lib/i18n';
import { Button, EmptyState } from '@/lib/ui';

export function NoPageMap({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState
      testID="okuyucu-hata"
      title={t('hata.baslik')}
      description={t('okuyucu.sayfaBilgisiYok')}
    >
      <Button
        testID="ayet-ayet-oku"
        variant="default"
        label={t('okuyucu.ayetAyetOku')}
        onPress={() => useSettings.getState().update({ readingLayout: 'ayet_ayet' })}
      />
      <Button testID="okuyucu-yeniden-dene" label={t('hata.yenidenDene')} onPress={onRetry} />
    </EmptyState>
  );
}
