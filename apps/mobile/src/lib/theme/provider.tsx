import { createContext, useContext, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { resolveTheme, type ThemeName, type ThemePreference } from './resolve';

// The default is used outside the provider (the root error boundary replaces the providers).
const ThemeContext = createContext<ThemeName>('kagit');

interface ThemeProviderProps {
  /** The user's setting; passed in because lib/ does not read features/. */
  preference: ThemePreference;
  children: ReactNode;
}

export function ThemeProvider({ preference, children }: ThemeProviderProps) {
  // useColorScheme subscribes to the system appearance and renders again when it changes.
  const colorScheme = useColorScheme();
  return (
    <ThemeContext.Provider value={resolveTheme(preference, colorScheme)}>
      {children}
    </ThemeContext.Provider>
  );
}

/** Name of the active theme. */
export function useTheme(): ThemeName {
  return useContext(ThemeContext);
}
