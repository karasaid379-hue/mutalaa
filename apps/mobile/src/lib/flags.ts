// Feature flags per build type (A21.5; Mobil mimari 10). Flags are fixed at build time: v1 has no remote flag
// service, so the matrix below is the whole truth.
import { flavor as currentFlavor, type Flavor } from './env';

type Rule = boolean | 'paket'; // 'paket': open when the pack behind the flag is visible in this build (isPackVisible)

const MATRIX = {
  mushafA: { dev: 'paket', internal: 'paket', public: 'paket' },
  mushafB: { dev: 'paket', internal: 'paket', public: 'paket' },
  kelimeKok: { dev: 'paket', internal: 'paket', public: 'paket' }, // every build; a separate, optional pack
  tecvidRenkleri: { dev: true, internal: false, public: false }, // V4 not verified
  mealSesi: { dev: true, internal: false, public: false }, // v1.x
  kelimeTakibi: { dev: true, internal: false, public: false }, // when the QUD word mapping is verified (K-41 item 9)
  hesapVeSenkron: { dev: false, internal: false, public: false }, // v1.x (K-15)
  tasarimVitrini: { dev: true, internal: true, public: false },
  gelistiriciMenusu: { dev: true, internal: true, public: false },
} as const satisfies Record<string, Record<Flavor, Rule>>;

export type FlagName = keyof typeof MATRIX;

/** Answers whether the pack behind a 'paket' flag is visible in the given build type. */
export type PackVisibilityLookup = (flag: FlagName, flavor: Flavor) => boolean;

/**
 * Pack visibility for 'paket' flags. The app knows no pack before A23 (manifest, pack records, isPackVisible in
 * src/packs/visibility.ts), so until then nothing is visible. A23 replaces the body with the real lookup.
 */
export const isFlagPackVisible: PackVisibilityLookup = () => false;

export interface FlagOptions {
  /** Build type to evaluate; defaults to the build type of this app. */
  flavor?: Flavor;
  /** Pack visibility lookup; defaults to isFlagPackVisible. */
  packVisible?: PackVisibilityLookup;
}

export function isFlagEnabled(
  flag: FlagName,
  { flavor = currentFlavor, packVisible = isFlagPackVisible }: FlagOptions = {},
): boolean {
  const rule: Rule = MATRIX[flag][flavor];
  return rule === 'paket' ? packVisible(flag, flavor) : rule;
}
