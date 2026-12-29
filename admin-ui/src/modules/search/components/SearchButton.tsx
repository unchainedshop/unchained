import { useIntl } from 'react-intl';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { useSearch } from '../SearchContext';

const SearchButton = ({ narrow }: { narrow: boolean }) => {
  const { open } = useSearch();
  const { formatMessage } = useIntl();
  const label = formatMessage({
    id: 'search',
    defaultMessage: 'Search',
  });

  return (
    <button
      type="button"
      onClick={open}
      className={`mx-2 flex items-center gap-2 rounded-md border border-border-default bg-surface px-3 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-raised hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-focus-ring ${
        narrow ? 'justify-center px-2' : 'mt-6 lg:mx-4 2xl:mx-6'
      }`}
      aria-label={label}
      title={label}
    >
      <MagnifyingGlassIcon className="h-4 w-4 shrink-0" />
      {!narrow && (
        <>
          <span className="flex-1 text-left">{label}</span>
          <kbd className="hidden rounded border border-border-default bg-surface-input px-1.5 py-0.5 text-xs text-text-muted lg:inline-flex">
            ⌘/Ctrl K
          </kbd>
        </>
      )}
    </button>
  );
};

export default SearchButton;
