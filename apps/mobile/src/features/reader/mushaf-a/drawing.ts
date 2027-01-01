// Which drawing of the mushaf page the reader takes: the flowing text (Mod C) or the lines of the Medina mushaf (Mod A,
// K-59). This is the only place that decides it. A26.4 answers from the setting, the flag of the platform and the state
// of the line tables in `core`; until then every reader has the flowing text.
export type MushafDrawing = 'akan' | 'medine';

export function useMushafDrawing(): MushafDrawing {
  return 'akan';
}
