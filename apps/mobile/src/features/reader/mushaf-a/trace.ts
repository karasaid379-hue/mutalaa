// What the acceptance on the phone reads (İ-38): where a finger met the page and what it found, and how long an open page
// was waited for. Only in builds with the developer menu, and only in the log of the phone; it names anchors and never
// the text.
import { isFlagEnabled } from '@/lib/flags';

export function trace(line: string): void {
  if (isFlagEnabled('gelistiriciMenusu')) console.info(`mushaf-a ${line}`);
}
