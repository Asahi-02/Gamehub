import { useState, useEffect } from 'react';
import { applyTheme, getSavedTheme, toggleSavedTheme } from '@hub/game-sdk';

export function useTheme() {
  const [theme, setTheme] = useState(getSavedTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = () => {
    const next = toggleSavedTheme();
    setTheme(next);
  };

  return { theme, isDark: theme === 'dark', toggleTheme };
}
