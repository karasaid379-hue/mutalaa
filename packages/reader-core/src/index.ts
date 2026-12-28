export const packageName = '@mutalaa/reader-core' as const;

export type { SqlExecutor, SqlValue } from './sql.js';
export { formatHlc, HlcError, nodeOfDevice, parseHlc, recv, tick } from './sync/hlc.js';
export type { Hlc } from './sync/hlc.js';

export { ayahAddress, ayahByIndex, segmentAyah, TextIntegrityError } from './segment.js';
export type {
  AyahAddress,
  AyahText,
  CanonicalText,
  DrawPiece,
  OtherPiece,
  SegmentedAyah,
  TextFault,
  WordPiece,
  WordSlice,
} from './segment.js';
export {
  isPageNumber,
  MUSHAF_LAYOUT,
  PAGE_COUNT,
  pageOfAyah,
  pageRange,
  readPageMap,
} from './page-map.js';
export type { PageMapFault, PageMapResult, PageMapRow, PageRange } from './page-map.js';
export { ayahEnd, buildPageBlocks, drawnText } from './page-model.js';
export type { AyahEndPart, FlowPart, GapPart, PageBlock, TextPart } from './page-model.js';
export { readMeal } from './meal.js';
export type { MealFault, MealResult, MealRow, MealText } from './meal.js';
export { offsetRatio, positionFromRatio } from './position.js';
export { lineOf, lineStart, mapLines, placeAtTop, topOfPlace } from './lines.js';
export { mealKey, mealParagraph, pageParagraphs } from './paragraphs.js';
export type { Paragraph, ReadingView } from './paragraphs.js';
export { ayahGroups, GROUP_AYAHS } from './groups.js';
export type { BoxOf, LineBox, LineMap, LineRange, ParagraphBox, ReadingPlace } from './lines.js';
export { juzOf } from './juz.js';
export { ayahFromInput, ayahFromNumbers, pageFromInput } from './address.js';
export {
  listMeals,
  loadAyahs,
  loadMarkers,
  loadMarkersOfKind,
  loadMeals,
  loadPageMap,
  loadSourceCredit,
  loadSourceCredits,
  loadSurah,
  loadSurahs,
} from './queries.js';
export type { AyahRange, MarkerKind, QuranMarker, SourceCredit, SurahInfo } from './queries.js';
export { MAX_REDIRECTS, REDIRECT_SCHEMA_VERSION, resolveAnchor } from './resolve.js';
export type {
  ActiveTarget,
  PackLocation,
  ResolveContext,
  ResolvedTarget,
  ResolveFault,
  ResolveResult,
} from './resolve.js';
