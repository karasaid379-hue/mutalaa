// A page by its number: the data and the drawing together (A24.3).
import { usePageContent } from '../hooks/usePageContent';
import type { AyahHighlight } from '../mushaf-c/AyahFlow';
import { PageView } from './PageView';

export function MushafPage({ page, ...highlight }: AyahHighlight & { page: number }) {
  return <PageView content={usePageContent(page)} {...highlight} />;
}
