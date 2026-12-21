// Public API of the settings feature. Telemetry (A21.6) is started with `useSettings.getState()`
// (`hataRaporlari`, `yuklemeDurumu`) and follows changes with `useSettings.subscribe`.
export type { MushafRender, ReadingLayout, SettingsData, TurnDirection } from './schema';
export { useSettings, type OkunamadiNedeni, type SettingsState, type YuklemeDurumu } from './store';
