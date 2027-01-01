// Feature flags per build type (A21.5; Mobil mimari 10). Flags are fixed at build time: v1 has no remote flag
// service, so the matrix below is the whole truth.
import { Platform } from 'react-native';
import { readLastManifest } from '@/packs/last-manifest';
import { flavor as currentFlavor, type Flavor } from './env';

// 'paket': open when the pack behind the flag is visible in this build (isFlagPackVisible).
type Rule = boolean | 'paket' | { android: boolean; ios: boolean };

const MATRIX = {
  // K-59: Android is open since İ-38 passed, iOS outside dev waits for İ-39. The reader also needs the line tables of core.
  mushafA: {
    dev: true,
    internal: { android: true, ios: false },
    public: { android: true, ios: false },
  },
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

/** The packs behind the 'paket' flags. */
const FLAG_PACKS: Partial<Record<FlagName, RegExp>> = {
  mushafB: /^mushaf-b$/,
  kelimeKok: /^kelime-kok$/,
};

/**
 * A pack is offered in this build when the last accepted manifest lists it: there is one signed manifest per build
 * type. The file itself is checked again with isPackVisible before it is opened (packs/validate.ts).
 */
export const isFlagPackVisible: PackVisibilityLookup = (flag, flavor) => {
  const pattern = FLAG_PACKS[flag];
  const manifest = readLastManifest()?.manifest;
  return (
    pattern !== undefined &&
    manifest?.flavor === flavor &&
    manifest.packs.some((pack) => pattern.test(pack.pack_id))
  );
};

export interface FlagOptions {
  /** Build type to evaluate; defaults to the build type of this app. */
  flavor?: Flavor;
  /** Platform to evaluate; defaults to the platform of this app. */
  platform?: 'android' | 'ios';
  /** Pack visibility lookup; defaults to isFlagPackVisible. */
  packVisible?: PackVisibilityLookup;
}

export function isFlagEnabled(
  flag: FlagName,
  {
    flavor = currentFlavor,
    platform = Platform.OS === 'ios' ? 'ios' : 'android',
    packVisible = isFlagPackVisible,
  }: FlagOptions = {},
): boolean {
  const rule: Rule = MATRIX[flag][flavor];
  if (typeof rule === 'object') return rule[platform];
  return rule === 'paket' ? packVisible(flag, flavor) : rule;
}
