// A page of Mushaf A for the trial (A26.1): its rows in their real sizes, and the places that the phone gave to its
// items. It shares the rows with the page of the reader (features/reader/mushaf-a).
import { PAGE_ROWS, type PageSize } from '@mutalaa/reader-core';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { HeadRow, MushafRow, sizeRow } from '@/features/reader';

import type { Box } from '../mushaf-a-measure';
import type { DrawnLine } from '../mushaf-a-pages';

/**
 * Collects the boxes of a page and says once when the last of them is there. With `advances` an item is there when both
 * of its events came, in whichever order.
 */
function collector(
  lines: readonly DrawnLine[],
  advances: boolean,
  done: (boxes: readonly (readonly Box[])[]) => void,
) {
  const boxes = lines.map((): Box[] => []);
  const places = lines.map((): Omit<Box, 'advance'>[] => []);
  const widths = lines.map((): number[] => []);
  let missing = lines.reduce(
    (sum, line) => sum + (line.kind === 'ayet' ? line.items.length : 1),
    0,
  );
  const check = (line: number, item: number) => {
    const place = places[line]![item];
    const advance = advances && lines[line]!.kind === 'ayet' ? widths[line]![item] : 0;
    if (place === undefined || advance === undefined || boxes[line]![item] !== undefined) return;
    boxes[line]![item] = { ...place, advance };
    missing -= 1;
    if (missing === 0) done(boxes);
  };
  return {
    place: (line: number, item: number, x: number, width: number) => {
      places[line]![item] ??= { x, width };
      check(line, item);
    },
    advance: (line: number, item: number, width: number) => {
      widths[line]![item] ??= width;
      check(line, item);
    },
  };
}

export interface MushafAPageProps {
  lines: readonly DrawnLine[];
  size: PageSize;
  fontFamily: string;
  /** Also asks for the widths that are not rounded. */
  advances: boolean;
  /** Once, when every item has its place: the boxes of each line, in reading order. */
  onDone: (boxes: readonly (readonly Box[])[]) => void;
}

/** Give it a `key`: another page is another component, so that all its places are measured. */
export function MushafAPage({ lines, size, fontFamily, advances, onDone }: MushafAPageProps) {
  const [collect] = useState(() => collector(lines, advances, onDone));
  const rows = useMemo(
    () =>
      lines.map((line, index) => ({
        line,
        drawn: line.kind === 'ayet' ? sizeRow(line, line.items, size) : null,
        onItem: (item: number, x: number, width: number) => collect.place(index, item, x, width),
        onAdvance: advances
          ? (item: number, width: number) => collect.advance(index, item, width)
          : undefined,
      })),
    [advances, collect, lines, size],
  );
  return (
    <View
      testID="mushaf-a-sayfa"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.page, { minHeight: size.rowHeight * PAGE_ROWS }]}
    >
      {rows.map(({ line, drawn, onItem, onAdvance }) =>
        line.kind === 'ayet' ? (
          <MushafRow
            key={line.line}
            items={line.items}
            drawn={drawn!}
            width={size.column}
            height={size.rowHeight}
            fontFamily={fontFamily}
            onItemLayout={onItem}
            onItemAdvance={onAdvance}
          />
        ) : (
          <HeadRow
            key={line.line}
            line={line}
            size={size}
            fontFamily={fontFamily}
            onLayout={() => onItem(0, 0, 0)}
          />
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { alignSelf: 'center', justifyContent: 'center', overflow: 'visible' },
});
