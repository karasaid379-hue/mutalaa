// Feature flags per build type (A21.5; Mobil mimari 10). Flags are fixed at build time: v1 has no remote flag
// service, so the matrix below is the whole truth.
import { readLastManifest } from '@/packs/last-manifest';
import { flavor as currentFlavor, type Flavor } from './env';

type Rule = boolean | 'paket'; // 'paket': open when the pack behind the flag is visible in this build (isFlagPackVisible)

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

/** The packs behind the 'paket' flags. */
const FLAG_PACKS: Partial<Record<FlagName, RegExp>> = {
  mushafA: /^mushaf-a-cuz-[0-9]{2}$/,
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
