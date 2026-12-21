// Theme names and the resolution of the 'sistem' preference (A21.4). Colour values are not here: A22 binds them
// from @mutalaa/ui-tokens.

export const THEME_PREFERENCES = ['sistem', 'kagit', 'ahar', 'gece'] as const;

export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ThemeName = Exclude<ThemePreference, 'sistem'>;

/** 'sistem' is Gece in the dark appearance and Kâğıt otherwise; a chosen theme ignores the system. */
export function resolveTheme(
  preference: ThemePreference,
  colorScheme: string | null | undefined,
): ThemeName {
  if (preference !== 'sistem') return preference;
  return colorScheme === 'dark' ? 'gece' : 'kagit';
}
