// One page of the trial of Mushaf A from the request until it is drawn (A26.1): it reads the text, draws the page and
// says how long both took. The places come before the platform makes its views, so the clock runs for two more frames:
// the first draws them, the second begins when that is done.
import type { PageSize } from '@mutalaa/reader-core';
import { useEffect, useRef, useState } from 'react';

import { useDatabases } from '@/db/DbGate';

import type { Box } from '../mushaf-a-measure';
import { loadLines, mushafPages, type DrawnLine } from '../mushaf-a-pages';
import { MushafAPage } from './MushafAPage';

export interface TrialResult {
  readonly lines: readonly DrawnLine[];
  /** Of each line, in reading order. */
  readonly boxes: readonly (readonly Box[])[];
  /** ms from the request: until the text was there, and until the page was drawn. */
  readonly text: number;
  readonly page: number;
}

export interface MushafATrialProps {
  page: number;
  size: PageSize;
  fontFamily: string;
  /** For the comparison of widths; it costs time, so a page that is timed goes without. */
  advances?: boolean;
  onDone: (result: TrialResult) => void;
  onFail: () => void;
}

/** Give it a `key` for each request. */
export function MushafATrial({
  page,
  size,
  fontFamily,
  advances = false,
  onDone,
  onFail,
}: MushafATrialProps) {
  const { sql } = useDatabases().content;
  const [lines, setLines] = useState<readonly DrawnLine[] | null>(null);
  const started = useRef(0);
  const read = useRef(0);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const rows = mushafPages()[page - 1]!;
    started.current = performance.now();
    loadLines(sql, rows).then(
      (loaded) => {
        read.current = performance.now() - started.current;
        if (active) setLines(loaded);
      },
      () => {
        if (active) onFail();
      },
    );
    return () => {
      active = false;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
    // Once: a new request is a new component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (lines === null) return null;
  return (
    <MushafAPage
      lines={lines}
      size={size}
      fontFamily={fontFamily}
      advances={advances}
      onDone={(boxes) => {
        frame.current = requestAnimationFrame(() => {
          frame.current = requestAnimationFrame(() => {
            frame.current = null;
            const ms = performance.now() - started.current;
            onDone({ lines, boxes, text: read.current, page: ms });
          });
        });
      }}
    />
  );
}
