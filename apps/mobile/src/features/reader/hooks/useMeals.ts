// The meal of the reader from `core` (A24.5; K-57 item 8). A translation that the content does not have is not offered,
// and the stored choice stays as it is.
import {
  listMeals,
  loadMeals,
  type MealResult,
  type PageRange,
  type SqlExecutor,
} from '@mutalaa/reader-core';
import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useDatabases } from '@/db/DbGate';
import { MEAL_IDS, useSettings, type MealId } from '@/features/settings';
import { AppError } from '@/lib/errors';
import { contentQuery, qk } from '@/lib/query';
import { captureError } from '@/lib/telemetry';

/** The translations of the content that the app knows, in the order of the app. */
export function useMealIds() {
  const { sql, coreVersion } = useDatabases().content;
  return useQuery({
    ...contentQuery,
    queryKey: qk.mealIds(coreVersion),
    queryFn: async () => {
      const found = await listMeals(sql);
      return MEAL_IDS.filter((id) => found.includes(id));
    },
    retry: false,
  });
}

/**
 * The translation that is shown: the chosen one, or another when the content does not have it. null without any,
 * undefined while the content has not answered.
 */
export function shownMeal(
  chosen: MealId,
  available: readonly MealId[] | undefined,
): MealId | null | undefined {
  if (available === undefined) return undefined;
  return available.includes(chosen) ? chosen : (available[0] ?? null);
}

export function useShownMeal() {
  const chosen = useSettings((state) => state.mealId);
  const ids = useMealIds();
  const { refetch } = ids;
  const retry = useCallback(() => void refetch(), [refetch]);
  return { meal: shownMeal(chosen, ids.data), failed: ids.isError, retry };
}

export type Meals =
  | { readonly state: 'yukleniyor' }
  | { readonly state: 'hata'; readonly retry: () => void }
  /** One result for each ayah of the range; none without a translation. */
  | { readonly state: 'hazir'; readonly results: readonly MealResult[] };

const NONE: readonly MealResult[] = [];

/** Ayahs by global order; a page range is one. */
type Range = Pick<PageRange, 'first' | 'last'>;

async function readMeals(sql: SqlExecutor, meal: MealId, range: Range, version: string) {
  const report = (error: unknown, errorKind: string) =>
    captureError(error, { errorKind, packId: 'core', packVersion: version });
  try {
    const results = await loadMeals(sql, meal, range);
    // A damaged unit is shown as such and reported: it is a fault of the content.
    for (const result of results) {
      if (result.state === 'bozuk') {
        report(new AppError('unknown', { cause: result.reason }), 'meal_birimi');
      }
    }
    return results;
  } catch (error) {
    report(error, 'meal_icerigi');
    throw error;
  }
}

/** `meal` null: none to read; undefined: not known yet. */
export function useMeals(meal: MealId | null | undefined, range: Range | null): Meals {
  const { sql, coreVersion } = useDatabases().content;
  const enabled = typeof meal === 'string' && range !== null;
  const query = useQuery({
    ...contentQuery,
    queryKey: qk.meals(meal ?? '', range?.first ?? 0, range?.last ?? 0, coreVersion),
    queryFn: () => readMeals(sql, meal!, range!, coreVersion),
    enabled,
    retry: false,
  });
  if (meal === null) return { state: 'hazir', results: NONE };
  if (query.isError) return { state: 'hata', retry: () => void query.refetch() };
  if (query.data === undefined) return { state: 'yukleniyor' };
  return { state: 'hazir', results: query.data };
}
