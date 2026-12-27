// What the tests of the reader screen make up of the phone: layouts, lines of a paragraph and scroll events.
import type { TestInstance } from 'test-renderer';

export const layoutOf = (width: number, height: number, y = 0) => ({
  nativeEvent: { layout: { x: 0, y, width, height } },
});

export const textOf = (node: TestInstance): string =>
  node.children.map((child) => (typeof child === 'string' ? child : textOf(child))).join('');

/** The text cut after every `size` words: the lines of a narrow or a wide page. */
export function linesOf(text: string, size: number, height: number) {
  const words = text.match(/[^ ]* */g)!.filter(Boolean);
  return Array.from({ length: Math.ceil(words.length / size) }, (_, line) => ({
    text: words.slice(line * size, (line + 1) * size).join(''),
    y: line * height,
    height,
  }));
}

/** A scroll event at `y` dp from the top. */
export const at = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y } } });
