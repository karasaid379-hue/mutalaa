// The stored reading position of the Quran (K-57 item 6, K-58 item 7): the row of this device in user.db is the truth;
// MMKV holds a copy of the last one that user.db took, for the case that user.db cannot be read.
import { readingPosition } from '@mutalaa/content-schema/user';
import {
  ayahAddress,
  ayahByIndex,
  pageOfAyah,
  pageRange,
  TextIntegrityError,
  type PageRange,
  type ReadingPlace,
  type ReadingView,
} from '@mutalaa/reader-core';
import { and, eq, isNull } from 'drizzle-orm';

import type { UserDb } from '@/db/user';
import { ensureDeviceId, writeUser } from '@/db/write';
import { kvStorage } from '@/lib/kv';
import { KV_KEYS } from '@/lib/kv-keys';
import { captureError } from '@/lib/telemetry';

/** `context` of the Quran in table reading_position. */
const CONTEXT = 'kuran';
/** The views whose text a ratio of this reader can belong to (K-57 item 6). */
const VIEWS: ReadonlySet<string> = new Set<ReadingView>(['mushaf-c', 'meal']);

export interface StoredPosition {
  readonly anchor: string;
  readonly offsetRatio: number;
  /** The text that the ratio belongs to. */
  readonly view: string;
  /** null while there is no page map. */
  readonly page: number | null;
}

/** The place that is stored; the page is derived from the anchor, so it is not read back. */
export type SavedPlace = Omit<StoredPosition, 'page'>;

function ownRow(user: UserDb) {
  return user
    .select()
    .from(readingPosition)
    .where(
      and(
        eq(readingPosition.deviceId, ensureDeviceId(user)),
        eq(readingPosition.context, CONTEXT),
        isNull(readingPosition.deletedAt),
      ),
    )
    .get();
}

/** The copy in MMKV; null when there is none or it is damaged. */
function copy(): StoredPosition | null {
  try {
    const value: unknown = JSON.parse(kvStorage.getItem(KV_KEYS.readingPosition) ?? 'null');
    if (typeof value !== 'object' || value === null) return null;
    const { anchor, offsetRatio, view, page } = value as Partial<StoredPosition>;
    return typeof anchor === 'string' && typeof offsetRatio === 'number' && typeof view === 'string'
      ? { anchor, offsetRatio, view, page: typeof page === 'number' ? page : null }
      : null;
  } catch {
    return null;
  }
}

/** The copy follows user.db; its own failure is told and changes nothing else (K-58 item 7). */
function keepCopy(position: StoredPosition): void {
  try {
    const text = JSON.stringify(position);
    if (kvStorage.getItem(KV_KEYS.readingPosition) !== text) {
      kvStorage.setItem(KV_KEYS.readingPosition, text);
    }
  } catch (error) {
    captureError(error, { errorKind: 'okuma_konumu' });
  }
}

/** The row as a position; the copy is made equal to it. */
function fromRow(row: NonNullable<ReturnType<typeof ownRow>>): SavedPlace {
  const { anchor, offsetRatio, view, page } = row;
  keepCopy({ anchor, offsetRatio, view, page });
  return { anchor, offsetRatio, view };
}

/**
 * The position to open with. No row in user.db means none, whatever the copy says. When user.db cannot be read the
 * copy stands in, and user.db is asked once more: a row that is there wins; without one the copy is written to it.
 */
export function loadPosition(user: UserDb): SavedPlace | null {
  try {
    const row = ownRow(user);
    return row ? fromRow(row) : null;
  } catch (error) {
    captureError(error, { errorKind: 'okuma_konumu' });
  }
  const stored = copy();
  if (stored === null) return null;
  const { anchor, offsetRatio, view } = stored;
  try {
    const row = ownRow(user);
    if (row) return fromRow(row);
    savePosition(user, stored);
  } catch (error) {
    captureError(error, { errorKind: 'okuma_konumu' });
  }
  return { anchor, offsetRatio, view };
}

/**
 * Writes user.db and, only when that succeeded, the copy. It does not throw; true when user.db took the position,
 * which is what "saved" means (K-58 item 7).
 */
export function savePosition(user: UserDb, position: StoredPosition): boolean {
  try {
    const row = ownRow(user);
    writeUser(user, (writer) => {
      if (row) writer.update('reading_position', row.id, position);
      else writer.insert('reading_position', { context: CONTEXT, ...position });
    });
  } catch (error) {
    captureError(error, { errorKind: 'okuma_konumu' });
    return false;
  }
  keepCopy(position);
  return true;
}

/**
 * Where the reader opens: the page is derived from the anchor. The start of page 1 when nothing is stored or the
 * anchor is not one of an ayah. A ratio of a view that this reader does not have belongs to another text, so it is
 * left out.
 */
export function openingPlace(
  pages: readonly PageRange[],
  saved: SavedPlace | null,
): { page: number; place: ReadingPlace } {
  if (saved !== null) {
    try {
      const page = pageOfAyah(pages, ayahAddress(saved.anchor).index);
      const place: ReadingPlace = VIEWS.has(saved.view)
        ? { anchor: saved.anchor, ratio: saved.offsetRatio, view: saved.view as ReadingView }
        : { anchor: saved.anchor, ratio: 0, view: 'mushaf-c' };
      if (page !== null) return { page, place };
    } catch (error) {
      if (!(error instanceof TextIntegrityError)) throw error;
    }
  }
  // A map that is `hazir` has all its pages.
  const anchor = ayahByIndex(pageRange(pages, 1)!.first).anchor;
  return { page: 1, place: { anchor, ratio: 0, view: 'mushaf-c' } };
}
