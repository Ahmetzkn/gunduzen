import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import {
  ObsidianPalette,
  ThemePalette,
  WarmPaperPalette,
} from '@/constants/theme';
import { getThemeMode, setThemeMode } from '@/db/repository';
import { ThemeMode } from '@/types/models';

interface ThemeContextValue {
  mode: ThemeMode;
  colors: ThemePalette;
  isDark: boolean;
  changeTheme: (next: ThemeMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'obsidian',
  colors: ObsidianPalette,
  isDark: true,
  changeTheme: async () => {},
});

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('obsidian');

  useEffect(() => {
    getThemeMode()
      .then((saved) => setMode(saved))
      .catch(() => {});
  }, []);

  const changeTheme = useCallback(async (next: ThemeMode) => {
    setMode(next);
    await setThemeMode(next);
  }, []);

  const colors = mode === 'paper' ? WarmPaperPalette : ObsidianPalette;

  return (
    <ThemeContext.Provider
      value={{
        mode,
        colors,
        isDark: mode === 'obsidian',
        changeTheme,
      }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
