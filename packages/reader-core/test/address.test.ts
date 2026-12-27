import { describe, expect, it } from 'vitest';
import { ayahFromInput, ayahFromNumbers, pageFromInput } from '../src/index.js';

describe('ayahFromInput', () => {
  it.each([
    ['1:1', 'q:1:1'],
    ['2:255', 'q:2:255'],
    ['114:6', 'q:114:6'],
    [' 2:286 ', 'q:2:286'],
    ['2 : 5', 'q:2:5'],
  ])('reads %j', (input, anchor) => {
    expect(ayahFromInput(input)).toBe(anchor);
  });

  it.each([
    '',
    '2',
    '2:',
    ':255',
    '2:287',
    '115:1',
    '0:1',
    '2:0',
    '02:5',
    '2:05',
    '2:255:3',
    '2:1-3',
    '2:5@0-3',
    '2.255',
    '2:2 5',
    '-2:5',
    'q:2:255',
    'Deneme 255',
    // Arabic-Indic and full width digits are not ASCII digits.
    '\u0662:\u0662\u0665\u0665',
    '\uFF12:\uFF15',
  ])('refuses %j', (input) => {
    expect(ayahFromInput(input)).toBeNull();
  });
});

describe('ayahFromNumbers', () => {
  it('takes the two parameters of a route', () => {
    expect(ayahFromNumbers('2', '255')).toBe('q:2:255');
  });

  // None of these may become a word or a range of the grammar.
  it.each([
    ['2:1', '5'],
    ['2', '1:3'],
    ['2', '1-3'],
    [' 2', '5'],
    ['2', ''],
    ['2', '287'],
    ['deneme', '1'],
  ])('refuses %j and %j', (sure, ayet) => {
    expect(ayahFromNumbers(sure, ayet)).toBeNull();
  });
});

describe('pageFromInput', () => {
  it.each([
    ['1', 1],
    [' 42 ', 42],
    ['604', 604],
  ])('reads %j', (input, page) => {
    expect(pageFromInput(input)).toBe(page);
  });

  it.each(['', '0', '605', '007', '1000', '-1', '1.5', '1e2', '2:5', '\u0664\u0662'])(
    'refuses %j',
    (input) => {
      expect(pageFromInput(input)).toBeNull();
    },
  );
});
