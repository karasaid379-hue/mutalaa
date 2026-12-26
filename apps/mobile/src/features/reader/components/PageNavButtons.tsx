// The buttons that turn the page, always there (K-57 item 5). Turning from right to left, the next page is on the
// left; the arrows point the way the page is turned (Tasarım sistemi 8).
import { PAGE_COUNT } from '@mutalaa/reader-core';
import { touchTarget } from '@mutalaa/ui-tokens/tokens';
import { View, type ViewStyle } from 'react-native';

import type { TurnDirection } from '@/features/settings';
import { t } from '@/lib/i18n';
import { BackIcon, ForwardIcon, Icon, ThemedText } from '@/lib/ui';
import { Button } from '@/lib/ui/reusables/button';
import { Text } from '@/lib/ui/reusables/text';

const target: ViewStyle = { minWidth: touchTarget, minHeight: touchTarget };

interface Turn {
  readonly testID: string;
  readonly label: string;
  readonly to: number;
}

function TurnButton({
  turn,
  side,
  onTurn,
}: {
  turn: Turn;
  side: 'sol' | 'sag';
  onTurn: (page: number) => void;
}) {
  return (
    <Button
      testID={turn.testID}
      variant="outline"
      accessibilityLabel={turn.label}
      disabled={turn.to < 1 || turn.to > PAGE_COUNT}
      onPress={() => onTurn(turn.to)}
      className="flex-1 px-2"
      style={target}
    >
      {side === 'sol' ? <Icon icon={BackIcon} /> : null}
      {/* Large letters take a second line rather than being cut. */}
      <Text className="shrink text-center">{turn.label}</Text>
      {side === 'sag' ? <Icon icon={ForwardIcon} /> : null}
    </Button>
  );
}

export function PageNavButtons({
  page,
  direction,
  onTurn,
}: {
  page: number;
  direction: TurnDirection;
  onTurn: (page: number) => void;
}) {
  const next = { testID: 'sonraki-sayfa', label: t('okuyucu.sonrakiSayfa'), to: page + 1 };
  const previous = { testID: 'onceki-sayfa', label: t('okuyucu.oncekiSayfa'), to: page - 1 };
  const [left, right] = direction === 'rtl' ? [next, previous] : [previous, next];
  return (
    <View testID="sayfa-dugmeleri" className="flex-row items-center gap-2 px-3 py-2">
      <TurnButton turn={left} side="sol" onTurn={onTurn} />
      <ThemedText
        testID="sayfa-numarasi"
        rol="aciklama"
        accessibilityLabel={t('okuyucu.sayfaNo', { no: page })}
      >
        {page}
      </ThemedText>
      <TurnButton turn={right} side="sag" onTurn={onTurn} />
    </View>
  );
}
