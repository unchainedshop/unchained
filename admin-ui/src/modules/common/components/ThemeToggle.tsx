import { MoonIcon, SunIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import { useIntl } from 'react-intl';
import useTheme from '../hooks/useTheme';

const ThemeToggle = () => {
  const { theme, setTheme } = useTheme();
  const { formatMessage } = useIntl();
  const label = formatMessage({
    id: 'toggle_theme',
    defaultMessage: 'Switch between light and dark mode',
  });

  const handleToggleTheme = () => {
    if (theme === 'dark') {
      setTheme('light');
    } else {
      setTheme('dark');
    }
  };

  return (
    <div className="inline-flex items-center z-50">
      <button
        type="button"
        className="group hover:cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-focus-ring hover:bg-surface-raised transition-colors rounded-md p-2"
        id="theme-toggle"
        title={label}
        aria-label={label}
        aria-pressed={theme === 'dark'}
        onClick={handleToggleTheme}
      >
        <SunIcon
          className={clsx(
            'w-6 h-6 text-text-secondary transition-all ease-out delay-1000',
            {
              hidden: theme === 'dark',
            },
          )}
        />
        <MoonIcon
          className={clsx(
            'w-6 h-6 text-yellow-200 group-hover:text-white transition-colors duration-200',
            {
              hidden: theme === 'light',
            },
          )}
        />
      </button>
    </div>
  );
};

export default ThemeToggle;
