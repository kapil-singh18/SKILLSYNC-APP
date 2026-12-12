import { Moon, Sun } from 'lucide-react';
import { useUiStore } from '../../store/uiStore';
import { IconButton } from '../ui';

export function ThemeToggle() {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  const nextLabel = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <IconButton
      aria-label={nextLabel}
      title={nextLabel}
      variant="ghost"
      size="sm"
      onClick={toggleTheme}
    >
      {theme === 'dark' ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </IconButton>
  );
}
