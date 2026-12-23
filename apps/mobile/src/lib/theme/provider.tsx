import { colors, themeVars } from '@mutalaa/ui-tokens/tokens';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { vars } from 'nativewind';
import { createContext, useContext, type ReactNode } from 'react';
import { useColorScheme, View } from 'react-native';

import { usePreview } from '../preview';
import { resolveTheme, type ThemeName, type ThemePreference } from './resolve';

// The default is used outside the provider.
const ThemeContext = createContext<ThemeName>('kagit');

/** The CSS variables of every theme; a class such as bg-yuzey reads them from the View below. */
const variables = {
  kagit: vars(themeVars.kagit),
  ahar: vars(themeVars.ahar),
  gece: vars(themeVars.gece),
};

/** The navigators, headers and tab bar take their colours from the library theme. */
function navigationTheme(name: ThemeName) {
  const base = name === 'gece' ? DarkTheme : DefaultTheme;
  const token = colors[name];
  return {
    ...base,
    colors: {
      primary: token.baglanti,
      background: token.yuzey,
      card: token.yuzey,
      text: token.metin,
      border: token.cizgi,
      notification: token.isaret,
    },
  };
}

const navigationThemes = {
  kagit: navigationTheme('kagit'),
  ahar: navigationTheme('ahar'),
  gece: navigationTheme('gece'),
};

const fill = { flex: 1 } as const;

interface ThemeProviderProps {
  /** The user's setting; passed in because lib/ does not read features/. */
  preference: ThemePreference;
  children: ReactNode;
}

export function ThemeProvider({ preference, children }: ThemeProviderProps) {
  // useColorScheme subscribes to the system appearance and renders again when it changes.
  const colorScheme = useColorScheme();
  const preview = usePreview((state) => state.theme);
  const theme = preview ?? resolveTheme(preference, colorScheme);
  return (
    <ThemeContext.Provider value={theme}>
      <NavigationThemeProvider value={navigationThemes[theme]}>
        {/* The PortalHost of the root layout is inside this View too: what it draws takes the variables. */}
        <View testID="tema-koku" style={[fill, variables[theme]]}>
          <StatusBar style={theme === 'gece' ? 'light' : 'dark'} />
          {children}
        </View>
      </NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

/** Name of the active theme. */
export function useTheme(): ThemeName {
  return useContext(ThemeContext);
}

/** Raw token colours of the active theme, for SVG, Reanimated and style objects. */
export function useThemeTokens() {
  return colors[useContext(ThemeContext)];
}
