// The chip that leads back after a jump (Okuma deneyimi 9): the one chip slot of a reader screen.
import { View } from 'react-native';

import { t } from '@/lib/i18n';
import { useAnnounced } from '@/lib/screen-reader';
import { Button, ThemedText } from '@/lib/ui';

export interface BackChipProps {
  /** Readable address of the start: "Bakara 255". */
  place: string;
  /** "Burada kal" could not write the position. */
  failed: boolean;
  onReturn: () => void;
  onStay: () => void;
}

export function BackChip({ place, failed, onReturn, onStay }: BackChipProps) {
  useAnnounced(failed ? t('zincir.yazilamadi') : null);
  return (
    <View testID="geri-don-cipi" className="gap-1 px-3 pb-2">
      {failed ? (
        <ThemedText testID="burada-kal-hata" accessibilityRole="alert" rol="aciklama">
          {t('zincir.yazilamadi')}
        </ThemedText>
      ) : null}
      {/* With large letters "Burada kal" takes a row of its own. */}
      <View className="flex-row flex-wrap items-center justify-center gap-2">
        <Button
          testID="geri-don"
          label={t('zincir.don', { yer: place })}
          spoken={t('zincir.donSesli', { yer: place })}
          onPress={onReturn}
        />
        <Button
          testID="burada-kal"
          variant="ghost"
          label={t('zincir.buradaKal')}
          onPress={onStay}
        />
      </View>
    </View>
  );
}
