// What a user can read: every text below an element has a colour and enough contrast with the background drawn
// behind it (WCAG 2.1 relative luminance). A text without a colour fails: on a device it takes the system's.
import { expect } from '@jest/globals';
import { StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';

export type Appearance = 'light' | 'dark';

function styleOf(node: TestInstance): { color?: unknown; backgroundColor?: unknown } {
  return StyleSheet.flatten(node.props.style) ?? {};
}

/** The colours of the library themes are written as rgb(); nothing else is expected here. */
export function luminance(color: unknown): number {
  const match = /^rgb\(([0-9]+), ([0-9]+), ([0-9]+)\)$/.exec(String(color));
  if (match === null) throw new Error(`not an rgb() colour: ${String(color)}`);
  const [red, green, blue] = match.slice(1).map((channel) => {
    const value = Number(channel) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

export function contrast(one: unknown, other: unknown): number {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (high! + 0.05) / (low! + 0.05);
}

/** Background of the nearest element around `node` that paints one. */
export function backgroundOf(node: TestInstance): unknown {
  for (let current: TestInstance | null = node; current !== null; current = current.parent) {
    const { backgroundColor } = styleOf(current);
    if (backgroundColor !== undefined && backgroundColor !== 'transparent') return backgroundColor;
  }
  return undefined;
}

/** Colour of a text; React Native hands it down from a Text to the texts inside it, not from a View. */
function colorOf(node: TestInstance): unknown {
  for (
    let current: TestInstance | null = node;
    current?.type === 'Text';
    current = current.parent
  ) {
    const { color } = styleOf(current);
    if (color !== undefined) return color;
  }
  return undefined;
}

export function expectReadable(root: TestInstance, appearance: Appearance): void {
  const texts = root.queryAll((node) => node.type === 'Text', { includeSelf: true });
  expect(texts.length).toBeGreaterThan(0);
  for (const text of texts) {
    const what = text.children.filter((child) => typeof child === 'string').join('');
    const color = colorOf(text);
    const background = backgroundOf(text);
    expect({ what, color }).toEqual({ what, color: expect.any(String) });
    expect({ what, background }).toEqual({ what, background: expect.any(String) });
    expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
    if (appearance === 'dark') expect(luminance(background)).toBeLessThan(0.1);
    else expect(luminance(background)).toBeGreaterThan(0.7);
  }
}
