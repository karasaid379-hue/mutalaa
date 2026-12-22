// Arabic fragments for the font samples of the developer screen (A21.3). Not typed by hand: they are copied code
// point for code point from the `ar-tz-*` records of shared/test-vectors/normalize/ar.jsonl (Tanzil Uthmani);
// `source` is the anchor of the record's note. test/dev-tools.test.tsx compares both with that file.
export const ARABIC_SAMPLES = [
  {
    id: 'ar-tz-0001',
    source: 'q:1:1',
    text: '\u0628\u0650\u0633\u0652\u0645\u0650 \u0671\u0644\u0644\u0651\u064e\u0647\u0650 \u0671\u0644\u0631\u0651\u064e\u062d\u0652\u0645\u064e\u0640\u0670\u0646\u0650 \u0671\u0644\u0631\u0651\u064e\u062d\u0650\u064a\u0645\u0650',
  },
  {
    id: 'ar-tz-0002',
    source: 'q:2:11',
    text: '\u0671\u0644\u0652\u0623\u064e\u0631\u0652\u0636\u0650',
  },
  { id: 'ar-tz-0003', source: 'q:2:51', text: '\u0645\u064f\u0648\u0633\u064e\u0649\u0670\u0653' },
  { id: 'ar-tz-0004', source: 'q:3:8', text: '\u0631\u064e\u062d\u0652\u0645\u064e\u0629\u064b' },
  {
    id: 'ar-tz-0005',
    source: 'q:5:88',
    text: '\u0645\u064f\u0624\u0652\u0645\u0650\u0646\u064f\u0648\u0646\u064e',
  },
  { id: 'ar-tz-0006', source: 'q:2:20', text: '\u0634\u064e\u0649\u0652\u0621\u064d' },
  {
    id: 'ar-tz-0007',
    source: 'q:2:189',
    text: '\u064a\u064e\u0633\u0652\u0640\u0654\u064e\u0644\u064f\u0648\u0646\u064e\u0643\u064e',
  },
] as const;
