// Tests for src/lib/query.ts (A21.4): defaults, focusManager on AppState, no onlineManager binding yet.
import { describe, expect, it, jest } from '@jest/globals';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';

describe('query.ts', () => {
  const addListener = jest.spyOn(AppState, 'addEventListener');
  const bindOnline = jest.spyOn(onlineManager, 'setEventListener');
  const { queryClient } =
    jest.requireActual<typeof import('../src/lib/query')>('../src/lib/query');

  it('retries twice and keeps data fresh for five minutes', () => {
    expect(queryClient.getDefaultOptions().queries).toEqual({ retry: 2, staleTime: 300_000 });
  });

  it('follows AppState with focusManager', () => {
    const calls = addListener.mock.calls.filter(([type]) => type === 'change');
    expect(calls).toHaveLength(1);
    const listener = calls[0]![1] as (state: AppStateStatus) => void;
    listener('background');
    expect(focusManager.isFocused()).toBe(false);
    listener('active');
    expect(focusManager.isFocused()).toBe(true);
  });

  it('leaves onlineManager alone until the network module is chosen (A23)', () => {
    expect(bindOnline).not.toHaveBeenCalled();
  });
});
