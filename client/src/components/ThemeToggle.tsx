import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { cn } from '../lib/cn';

type Theme = 'light' | 'dark';

const STORAGE_KEY = 'eventsync-theme';

function readTheme(): Theme {
  if (typeof document === 'undefined') return 'light';

  const current = document.documentElement.dataset.theme;
  if (current === 'dark' || current === 'light') return current;

  return 'light';
}

export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Storage may be unavailable in private contexts; the in-memory theme still works.
    }
  }, [theme]);

  const nextTheme = theme === 'light' ? 'dark' : 'light';

  return (
    <button
      type="button"
      onClick={() => setTheme(nextTheme)}
      aria-label={`Switch to ${nextTheme} mode`}
      title={`Switch to ${nextTheme} mode`}
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink-600 transition-colors hover:border-line-strong hover:text-ink-950',
        className,
      )}
    >
      {theme === 'light' ? (
        <Moon size={16} aria-hidden="true" />
      ) : (
        <Sun size={16} aria-hidden="true" />
      )}
    </button>
  );
}
