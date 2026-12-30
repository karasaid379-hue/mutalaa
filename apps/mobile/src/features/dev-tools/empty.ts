// What a public bundle gets instead of this folder (ME-3, metro.config.js). Only type imports are allowed here:
// a value import of this folder would resolve to this file again.
const empty = {
  DeveloperScreen: () => null,
  DatabaseScreen: () => null,
  DrawingScreen: () => null,
  SelectionTrialScreen: () => null,
  TimingTrialScreen: () => null,
  MushafTrialScreen: () => null,
} satisfies typeof import('./index');

export const {
  DeveloperScreen,
  DatabaseScreen,
  DrawingScreen,
  SelectionTrialScreen,
  TimingTrialScreen,
  MushafTrialScreen,
} = empty;
