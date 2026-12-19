/** The navigation state of a counterpart link: the opened unit takes focus and is announced (see `UnitDetailView`). */
export const FOCUS_UNIT_STATE = { focusUnit: true } as const;

/** Whether a location state asks the detail to take focus. */
export function wantsUnitFocus(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as Record<string, unknown>).focusUnit === true
  );
}
