// Public API of the settings feature. Telemetry (A21.6) is started with `useSettings.getState()`
// (`hataRaporlari`, `yuklemeDurumu`) and follows changes with `useSettings.subscribe`.
export {
  AboutScreen,
  AccessibilitySettingsScreen,
  AppearanceSettingsScreen,
  MushafSettingsScreen,
  ProgressSettingsScreen,
  ReadingSettingsScreen,
  ReciterSettingsScreen,
  SourcesScreen,
} from './components/screens';
export { SettingsScreen } from './components/SettingsScreen';
export {
  MEAL_IDS,
  type MealId,
  type MushafRender,
  type ReadingLayout,
  type SettingsData,
  type TurnDirection,
} from './schema';
export { useSettings, type OkunamadiNedeni, type SettingsState, type YuklemeDurumu } from './store';
