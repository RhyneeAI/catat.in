import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  AppTheme,
  getTheme,
  loadPersistedThemeMode,
  savePersistedThemeMode,
  toggleThemeMode,
} from '../theme/theme';
import { ThemeMode } from '../types/models';

interface ThemeContextValue {
  mode: ThemeMode;
  theme: AppTheme;
  toggleTheme: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'light',
  theme: getTheme('light'),
  toggleTheme: async () => {},
  setThemeMode: async () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState<ThemeMode>('light');

  useEffect(() => {
    loadPersistedThemeMode().then((loaded) => setMode(loaded));
  }, []);

  const setThemeMode = async (nextMode: ThemeMode) => {
    setMode(nextMode);
    await savePersistedThemeMode(nextMode);
  };

  const toggleTheme = async () => {
    const nextMode = toggleThemeMode(mode);
    await setThemeMode(nextMode);
  };

  return (
    <ThemeContext.Provider
      value={{
        mode,
        theme: getTheme(mode),
        toggleTheme,
        setThemeMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
