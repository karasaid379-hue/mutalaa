// Which drawing of the mushaf page the reader takes: the flowing text (Mod C) or the lines of the Medina mushaf (Mod A,
// K-59). This is the only place that decides it, from the flag of the platform, the line tables of `core` and the
// setting. A `core` without the tables, or with wrong ones, closes Mushaf A only.
import { checkLineLayout, type SqlExecutor } from '@mutalaa/reader-core';
import { useQuery } from '@tanstack/react-query';

import { useDatabases } from '@/db/DbGate';
import { useSettings } from '@/features/settings';
import { AppError } from '@/lib/errors';
import { isFlagEnabled } from '@/lib/flags';
import { contentQuery, qk } from '@/lib/query';
import { captureError } from '@/lib/telemetry';

/** `bekliyor`: the lines are chosen, and whether `core` has them is not known yet. */
export type MushafDrawing = 'akan' | 'medine' | 'bekliyor';

async function readLineLayout(sql: SqlExecutor, version: string): Promise<boolean> {
  const report = (error: unknown) =>
    captureError(error, { errorKind: 'satir_duzeni', packId: 'core', packVersion: version });
  let layout;
  try {
    layout = await checkLineLayout(sql);
  } catch (error) {
    report(error);
    throw error;
  }
  // A pack from before the tables is a good pack.
  if (layout.state === 'bozuk') report(new AppError('unknown', { cause: layout.reason }));
  return layout.state === 'hazir';
}

/** Whether Mushaf A can be drawn here; undefined while it is not known. `asked` false: nobody needs the answer. */
function useLines(asked: boolean): boolean | undefined {
  const { sql, coreVersion } = useDatabases().content;
  const enabled = asked && isFlagEnabled('mushafA');
  const query = useQuery({
    ...contentQuery,
    queryKey: qk.lineLayout(coreVersion),
    queryFn: () => readLineLayout(sql, coreVersion),
    enabled,
    retry: false,
  });
  return enabled && !query.isError ? query.data : false;
}

/** For the setting: it offers the lines only where they can be drawn. */
export const useMedineOffered = (): boolean => useLines(true) === true;

/** The stored choice stays when the lines are missing. */
export function useMushafDrawing(): MushafDrawing {
  const chosen = useSettings((state) => state.mushafRender === 'A');
  const lines = useLines(chosen);
  if (!chosen || lines === false) return 'akan';
  return lines === undefined ? 'bekliyor' : 'medine';
}
