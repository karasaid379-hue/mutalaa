// What a public bundle gets instead of this folder (metro.config.js). Only type imports are allowed here: a value
// import of this folder would resolve to this file again.
const empty = {
  ShowcaseScreen: () => null,
} satisfies typeof import('./index');

export const { ShowcaseScreen } = empty;
