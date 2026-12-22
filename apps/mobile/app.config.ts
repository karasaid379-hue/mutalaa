// Dynamic Expo config (A21.5; Mobil mimari 10). The build type comes from APP_FLAVOR (dev | internal | public).
// `eas.json` sets it per profile, `scripts/with-flavor.mjs` sets it for the local scripts, and it defaults to dev.
// app.config.ts replaces app.json: there is no second static config.
/// <reference types="node" />
import type { ConfigContext, ExpoConfig } from 'expo/config';

const FLAVORS = ['dev', 'internal', 'public'] as const;
type Flavor = (typeof FLAVORS)[number];

function readFlavor(value: string | undefined): Flavor {
  if (value === undefined) return 'dev';
  const flavor = FLAVORS.find((candidate) => candidate === value);
  if (flavor === undefined) {
    throw new Error(
      `APP_FLAVOR gecersiz: ${JSON.stringify(value)} (beklenen: ${FLAVORS.join(', ')}).`,
    );
  }
  return flavor;
}

const flavor = readFlavor(process.env.APP_FLAVOR);

// Application IDs are placeholders until the domain is decided (Mobil mimari 10).
const APP_ID: Record<Flavor, string> = {
  dev: 'app.mutalaa.dev',
  internal: 'app.mutalaa.internal',
  public: 'app.mutalaa',
};
const SCHEME: Record<Flavor, string> = {
  dev: 'mutalaa-dev',
  internal: 'mutalaa-internal',
  public: 'mutalaa',
};

// EAS project ID (İ-15). `eas init` cannot edit a dynamic config, so A21.7 writes the ID here by hand after
// `eas init`. While it is null, neither `updates.url` nor `extra.eas` is written and the config stays valid.
const EAS_PROJECT_ID = 'e261c94b-5238-4210-b4d3-9bb292748651' as string | null;

// Static font list: the expo-font plugin accepts only lower-case .ttf, .otf, .woff and .woff2 extensions and
// skips anything else without a message. File names are PostScript names, so Android and iOS use the same
// family name (src/lib/fonts.ts maps weight and style to these names; test/node/fonts.test.mjs keeps both in step).
const FONT_FILES = [
  'Literata-Regular',
  'Literata-Italic',
  'Literata-Medium',
  'Literata-SemiBold',
  'Literata-Bold',
  'Literata-BoldItalic',
  'IBMPlexSans',
  'IBMPlexSans-Italic',
  'IBMPlexSans-Medm',
  'IBMPlexSans-SmBld',
  'IBMPlexSans-Bold',
  'IBMPlexSans-BoldItalic',
  'AmiriQuran-Regular',
  'Amiri-Regular',
  'Amiri-Bold',
  'NotoNaskhArabic-Regular',
  'NotoNaskhArabic-Medium',
  'NotoNaskhArabic-SemiBold',
  'NotoNaskhArabic-Bold',
  'ScheherazadeNew-Regular',
  'ScheherazadeNew-Medium',
  'ScheherazadeNew-SemiBold',
  'ScheherazadeNew-Bold',
].map((name) => `./assets/fonts/${name}.ttf`);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: flavor === 'public' ? 'Mütâlaa' : `Mütâlaa ${flavor}`,
  slug: 'mutalaa',
  version: '0.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: SCHEME[flavor],
  userInterfaceStyle: 'automatic',
  ios: { bundleIdentifier: APP_ID[flavor], supportsTablet: true },
  android: {
    package: APP_ID[flavor],
    adaptiveIcon: {
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // The app never records audio. recordAudioAndroid: false only stops expo-audio from adding the permission;
    // it does not remove one that another library adds, so the permission is also blocked here.
    // android.softwareKeyboardLayoutMode is deliberately not set: the default (resize) is what TrueSheet needs.
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
  },
  runtimeVersion: { policy: 'fingerprint' },
  ...(EAS_PROJECT_ID === null ? {} : { updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` } }),
  plugins: [
    // No generated /_sitemap route: it would list the route names, the developer screen included.
    ['expo-router', { sitemap: false }],
    [
      'expo-audio',
      {
        microphonePermission: false,
        recordAudioAndroid: false,
        enableBackgroundRecording: false,
        // Background playback is for the Quran and Risale listening and the mini player (A27); it is switched on
        // now because switching it on later needs a new native build.
        enableBackgroundPlayback: true,
      },
    ],
    ['expo-sqlite', { enableFTS: true }],
    ['expo-font', { fonts: FONT_FILES }],
    ['expo-splash-screen', { image: './assets/images/splash-icon.png', imageWidth: 76 }],
    ['expo-build-properties', { android: { minSdkVersion: 24 } }],
    // organization, project and url are not written here: SENTRY_ORG, SENTRY_PROJECT and SENTRY_URL come from
    // the EAS environment, so the values live in one place.
    '@sentry/react-native/expo',
  ],
  extra: {
    flavor,
    manifestUrl: process.env.MANIFEST_URL ?? null,
    sentryDsn: process.env.SENTRY_DSN ?? null,
    ...(EAS_PROJECT_ID === null ? {} : { eas: { projectId: EAS_PROJECT_ID } }),
  },
});
