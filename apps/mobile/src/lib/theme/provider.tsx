import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { createContext, useContext, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { resolveTheme, type ThemeName, type ThemePreference } from './resolve';

// The default is used outside the provider.
const ThemeContext = createContext<ThemeName>('kagit');

interface ThemeProviderProps {
  /** The user's setting; passed in because lib/ does not read features/. */
  preference: ThemePreference;
  children: ReactNode;
}

export function ThemeProvider({ preference, children }: ThemeProviderProps) {
  // useColorScheme subscribes to the system appearance and renders again when it changes.
  const colorScheme = useColorScheme();
  const theme = resolveTheme(preference, colorScheme);
  return (
    <ThemeContext.Provider value={theme}>
      {/* The navigators, Screen and ThemedText take their colours from the library theme, which is light unless
          it is told otherwise. A22 replaces the two library themes with the design tokens. */}
      <NavigationThemeProvider value={theme === 'gece' ? DarkTheme : DefaultTheme}>
        {children}
      </NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

/** Name of the active theme. */
export function useTheme(): ThemeName {
  return useContext(ThemeContext);
}
