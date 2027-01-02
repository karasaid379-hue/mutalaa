// The buttons that turn the page, always there (K-57 item 5). Turning from right to left, the next page is on the
// left; the arrows point the way the page is turned (Tasarım sistemi 8). While there is no page map the pager goes by
// groups of ayahs, and the buttons say so. At the accessibility sizes of the system font the number takes a row of its
// own and the arrows go: beside them a word of a label would be cut in two.
import { MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from '@mutalaa/reader-core';
import { touchTarget } from '@mutalaa/ui-tokens/tokens';
import { useWindowDimensions, View, type ViewStyle } from 'react-native';

import type { TurnDirection } from '@/features/settings';
import { t } from '@/lib/i18n';
import {
  BackIcon,
  ForwardIcon,
  Icon,
  IconButton,
  ThemedText,
  useFontScale,
  ZoomInIcon,
  ZoomOutIcon,
} from '@/lib/ui';
import { Button } from '@/lib/ui/reusables/button';
import { Text } from '@/lib/ui/reusables/text';

import { useReader } from '../hooks/useReader';
import { ONE_COLUMN_SCALE } from '../layout';

const target: ViewStyle = { minWidth: touchTarget, minHeight: touchTarget };

interface Turn {
  readonly testID: string;
  readonly label: string;
  readonly to: number;
}

function TurnButton({
  turn,
  side,
  large,
  arrow,
  count,
  onTurn,
}: {
  turn: Turn;
  side: 'sol' | 'sag';
  large: boolean;
  arrow: boolean;
  count: number;
  onTurn: (page: number) => void;
}) {
  return (
    <Button
      testID={turn.testID}
      variant="outline"
      accessibilityLabel={turn.label}
      disabled={turn.to < 1 || turn.to > count}
      onPress={() => onTurn(turn.to)}
      className={large ? 'flex-1 px-1' : 'flex-1 px-2'}
      style={target}
    >
      {arrow && side === 'sol' ? <Icon icon={BackIcon} /> : null}
      {/* Large letters take a second line rather than being cut. */}
      <Text className="shrink text-center">{turn.label}</Text>
      {arrow && side === 'sag' ? <Icon icon={ForwardIcon} /> : null}
    </Button>
  );
}

/** In dp: below this the two zoom buttons leave too little beside them for "Sonraki sayfa" without cutting a word. */
const roomWithZoom = (fontScale: number) => 175 + 145 * fontScale;

/** "Büyüt" or "Küçült" (K-59 item 8): what two fingers do on a page of Mushaf A. The page follows the store. */
function ZoomButton({ by }: { by: 1 | -1 }) {
  const zoom = useReader((state) => state.zoom);
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom + by * ZOOM_STEP));
  return (
    <IconButton
      testID={by > 0 ? 'sayfa-buyut' : 'sayfa-kucult'}
      icon={by > 0 ? ZoomInIcon : ZoomOutIcon}
      label={t(by > 0 ? 'okuyucu.buyut' : 'okuyucu.kucult')}
      accessibilityValue={{ text: t('genel.yuzde', { deger: Math.round(zoom * 100) }) }}
      disabled={next === zoom}
      onPress={() => useReader.setState({ zoom: next })}
    />
  );
}

export interface PageNavButtonsProps {
  page: number;
  count: number;
  direction: TurnDirection;
  /** The first and the last ayah of a group; left out for a mushaf page. */
  group?: { readonly first: number; readonly last: number };
  /** The page can be enlarged: its buttons stand around the number, and the arrows make room for them. */
  zoom?: boolean;
  onTurn: (page: number) => void;
}

export function PageNavButtons({
  page,
  count,
  direction,
  group,
  zoom = false,
  onTurn,
}: PageNavButtonsProps) {
  const next = {
    testID: 'sonraki-sayfa',
    label: t(group ? 'okuyucu.sonrakiBolum' : 'okuyucu.sonrakiSayfa'),
    to: page + 1,
  };
  const previous = {
    testID: 'onceki-sayfa',
    label: t(group ? 'okuyucu.oncekiBolum' : 'okuyucu.oncekiSayfa'),
    to: page - 1,
  };
  const [left, right] = direction === 'rtl' ? [next, previous] : [previous, next];
  const fontScale = useFontScale();
  const { width } = useWindowDimensions();
  const large = fontScale >= ONE_COLUMN_SCALE || (zoom && width < roomWithZoom(fontScale));
  const number = (
    <ThemedText
      testID="sayfa-numarasi"
      rol="aciklama"
      className={large && !zoom ? 'text-center' : undefined}
      accessibilityLabel={
        group
          ? t('okuyucu.bolumAralik', { ilk: group.first, son: group.last })
          : t('okuyucu.sayfaNo', { no: page })
      }
    >
      {group ? `${group.first}–${group.last}` : page}
    </ThemedText>
  );
  const middle = zoom ? (
    <View className="flex-row items-center justify-center">
      <ZoomButton by={-1} />
      {number}
      <ZoomButton by={1} />
    </View>
  ) : (
    number
  );
  const button = (turn: Turn, side: 'sol' | 'sag') => (
    <TurnButton
      turn={turn}
      side={side}
      large={large}
      arrow={!large && !zoom}
      count={count}
      onTurn={onTurn}
    />
  );
  return large ? (
    <View testID="sayfa-dugmeleri" className="gap-1 px-3 py-2">
      {middle}
      <View className="flex-row gap-2">
        {button(left, 'sol')}
        {button(right, 'sag')}
      </View>
    </View>
  ) : (
    <View testID="sayfa-dugmeleri" className="flex-row items-center gap-2 px-3 py-2">
      {button(left, 'sol')}
      {middle}
      {button(right, 'sag')}
    </View>
  );
}
