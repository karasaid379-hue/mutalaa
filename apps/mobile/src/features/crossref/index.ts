// Public API of the cross references (K-58): the word card, the panel of links and the way back after a jump.
export type { ArabicBox } from './arabic';
export { ConfidenceBadge } from './ConfidenceBadge';
export { askLinks, type PanelData } from './data';
export { readableAddress, type SurahName } from './labels';
export { LinkResult, type LinkResultProps } from './LinkResult';
export { BackChip, type BackChipProps } from './BackChip';
export { Breadcrumb, type BreadcrumbProps, type BreadcrumbStep } from './Breadcrumb';
export { WordCard, type WordCardProps } from './WordCard';
export { StudySheet, type StudySheetProps } from './StudySheet';
export {
  selectionStudy,
  showsPanel,
  withoutStep,
  withStep,
  wordStudy,
  type JumpTarget,
  type PanelQuery,
  type Study,
} from './types';
