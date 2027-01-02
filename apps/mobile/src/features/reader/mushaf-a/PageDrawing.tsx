// The rows of a page of Mushaf A (A26.3). Only the eyes find this layer: a screen reader has PageLayer beside it.
import {
  type DrawnItem,
  type DrawnLine,
  type ItemBox,
  type PageSize,
  type SelectionPart,
  ayahOfItem,
} from '@mutalaa/reader-core';
import { memo, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';

import { isSelected, useSelectedParts } from '../selection/pick';
import { HeadRow } from './HeadRow';
import { LOOK, MushafRow, sizeRow, type RowHandle } from './MushafRow';

export interface DrawingHandle {
  /** The items of a line with their places from the left end of the column; null: a heading, or not laid out yet. */
  boxes: (line: number) => readonly ItemBox[] | null;
}

/** Top of a line in the page; a line number may have a fraction. A page of eight lines stands in the middle. */
export const lineTop = (lines: readonly DrawnLine[], size: PageSize, line: number): number =>
  size.head +
  (size.height - size.head - size.foot - lines.length * size.rowHeight) / 2 +
  line * size.rowHeight;

export interface PageDrawingProps {
  ref: Ref<DrawingHandle>;
  lines: readonly DrawnLine[];
  size: PageSize;
  fontFamily: string;
  activeAyah: string | undefined;
}

export const PageDrawing = memo(function PageDrawing({
  ref,
  lines,
  size,
  fontFamily,
  activeAyah,
}: PageDrawingProps) {
  const selected = useSelectedParts('kuran');
  const handles = useRef<(RowHandle | null)[]>([]);
  useImperativeHandle(ref, () => ({ boxes: (line) => handles.current[line]?.boxes() ?? null }), []);
  // The same functions and sizes for the life of a line: a row that did not change is not drawn again.
  const rows = useMemo(
    () =>
      lines.map((line, index) => ({
        line,
        drawn: line.kind === 'ayet' ? sizeRow(line, line.items, size) : null,
        keep: (handle: RowHandle | null) => {
          handles.current[index] = handle;
        },
      })),
    [lines, size],
  );

  const looks = lines.map((line) =>
    line.kind === 'ayet' ? looksOf(line.items, selected, activeAyah) : undefined,
  );
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.page,
        { height: size.height, paddingTop: size.head, paddingBottom: size.foot },
      ]}
    >
      {rows.map(({ line, drawn }, index) =>
        line.kind === 'ayet' && looks[index] !== undefined ? (
          <View
            key={`zemin-${line.line}`}
            style={[styles.ground, { top: lineTop(lines, size, index) }]}
          >
            <MushafRow
              ground
              items={line.items}
              drawn={drawn!}
              width={size.column}
              height={size.rowHeight}
              fontFamily={fontFamily}
              looks={looks[index]}
            />
          </View>
        ) : null,
      )}
      {rows.map(({ line, drawn, keep }, index) =>
        line.kind === 'ayet' ? (
          <MushafRow
            key={line.line}
            ref={keep}
            items={line.items}
            drawn={drawn!}
            width={size.column}
            height={size.rowHeight}
            fontFamily={fontFamily}
            looks={looks[index]}
          />
        ) : (
          <HeadRow key={line.line} line={line} size={size} fontFamily={fontFamily} />
        ),
      )}
    </View>
  );
});

/** The mark is selected with the whole ayah only, as in Mod C. */
export function isPicked(
  item: DrawnItem,
  ayah: string,
  selected: ReadonlyMap<string, SelectionPart> | null,
): boolean {
  const part = selected?.get(ayah);
  return item.kind === 'isaret' ? part?.words === null : isSelected(part, item.anchor);
}

function looksOf(
  items: readonly DrawnItem[],
  selected: ReadonlyMap<string, SelectionPart> | null,
  activeAyah: string | undefined,
): string | undefined {
  if (selected === null && activeAyah === undefined) return undefined;
  const looks = items.map((item) => {
    const ayah = ayahOfItem(item);
    if (isPicked(item, ayah, selected)) return LOOK.picked;
    return ayah === activeAyah ? LOOK.active : LOOK.none;
  });
  return looks.every((look) => look === LOOK.none) ? undefined : looks.join('');
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  ground: { position: 'absolute', left: 0, right: 0, alignItems: 'center', overflow: 'visible' },
});
