// Public API of the reader (Oku). The reader itself is built in A24 and A25.
export { MushafPage } from './components/MushafPage';
export { pageAnnouncement, surahTitle, type Surahs } from './components/page-label';
export { PageView, type PageViewProps } from './components/PageView';
export { ReaderScreen, FihristScreen } from './components/screens';
export { usePageContent, type PageContent } from './hooks/usePageContent';
export type { AyahHighlight } from './mushaf-c/AyahFlow';
export { AyahMarker } from './mushaf-c/AyahMarker';
export { QuranText } from './mushaf-c/QuranText';
export { Pager } from './pager/Pager';
