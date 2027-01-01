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
export { ayahEnd, bindSigns, buildPageBlocks, drawnText } from './page-model.js';
export type { AyahEndPart, FlowPart, GapPart, PageBlock, TextPart } from './page-model.js';
export { readMeal } from './meal.js';
export type { MealFault, MealResult, MealRow, MealText } from './meal.js';
export { offsetRatio, positionFromRatio } from './position.js';
export { expandToWords, wordRanges } from './turkish-words.js';
export {
  MAX_SELECTION_AYAHS,
  quranText,
  selectionParts,
  selectMeal,
  selectWords,
} from './selection.js';
export type {
  MealPoint,
  SelectionKind,
  SelectionPart,
  SelectionResult,
  TextSelection,
  WordPoint,
  WordRange,
} from './selection.js';
export { addressRanges, copyText, shareLinks, shareMessage } from './share.js';
export type { AddressRange, CopyPart } from './share.js';
export { chainAfterJump, chainAfterMove, chainBack, MAX_CHAIN, samePlace } from './backstack.js';
export type { ChainEntry, ChainStep } from './backstack.js';
export { loadWordInfo } from './word-card.js';
export type { CardFlavor, WordInfo, WordMeaning } from './word-card.js';
export type { CodePointRange } from './turkish-words.js';
export { loadLinks } from './links/load.js';
export type { AyahPart, LinkData, LinkQuery, LinkSources, MealSpan } from './links/load.js';
export {
  FIRST_ROWS,
  LINK_GROUPS,
  linkSections,
  mergeLinks,
  MORE_ROWS,
  SHOWN_REASONS,
} from './links/model.js';
export type {
  LinkCandidate,
  LinkClass,
  LinkGroup,
  LinkOrder,
  LinkReason,
  LinkResult,
  LinkSection,
  LinkType,
} from './links/model.js';
export { SNIPPET_LENGTH, snippetOf } from './links/snippet.js';
export type { Snippet } from './links/snippet.js';
export { loadRowTexts } from './links/texts.js';
export type { RowText } from './links/texts.js';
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
export { drawnWord } from './mushaf-a/drawn-word.js';
export { COLUMN_MILLI, MIN_SPACE_MILLI, rowLayout, SPACE_MILLI } from './mushaf-a/row-layout.js';
export type { RowLayout, RowSize } from './mushaf-a/row-layout.js';
export { drawnMark, drawnWords, rowItems, startsGroup } from './mushaf-a/row-items.js';
export type { DrawnWord, RowItem, RowWords } from './mushaf-a/row-items.js';
export {
  drawnRow,
  itemPositions,
  MIN_ROW_EMS,
  PAGE_ROWS,
  PAGE_SIDE,
  pageSize,
} from './mushaf-a/page-size.js';
export type { DrawnRow, PageSize } from './mushaf-a/page-size.js';
export {
  checkLineLayout,
  LINE_LAYOUT,
  linesOnPage,
  loadPageLines,
} from './mushaf-a/line-layout.js';
export type {
  AyahLine,
  HeadLine,
  LineLayoutFault,
  LineLayoutState,
  PageLine,
} from './mushaf-a/line-layout.js';
export {
  MAX_ZOOM,
  MIN_ZOOM,
  settle,
  toPage,
  toScreen,
  ZOOM_STEP,
  zoomAt,
} from './mushaf-a/page-view.js';
export type { PageSpace, PageTransform, Point } from './mushaf-a/page-view.js';
export { hitTest, TARGET_WIDTH } from './mushaf-a/hit-test.js';
export type { ItemBox, RowBox } from './mushaf-a/hit-test.js';
export { HOLD_MS, NO_PRESS, press, PRESS_SLOP } from './mushaf-a/press.js';
export type { PressAction, PressEvent, PressState, PressStep } from './mushaf-a/press.js';
export {
  ayahOfItem,
  drawLines,
  pageBands,
  placeOfRow,
  rowOfOffset,
  rowOfPlace,
} from './mushaf-a/drawn-page.js';
export type {
  DrawnAyahLine,
  DrawnHeadLine,
  DrawnItem,
  DrawnLine,
  PageBand,
} from './mushaf-a/drawn-page.js';
