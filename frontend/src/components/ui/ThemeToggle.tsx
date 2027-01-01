import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../utils/theme';

export const ThemeToggle: React.FC = () => {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      onClick={toggle}
      aria-label={dark ? 'Switch to the warm look' : 'Switch to the charcoal look'}
      title={dark ? 'Warm look' : 'Charcoal look'}
      className="p-1.5 rounded-ctl text-ink-muted hover:bg-surface-muted hover:text-ink"
    >
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};
