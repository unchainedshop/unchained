import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent, ReactNode } from 'react';
import clsx from 'clsx';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import { Dialog, DialogBackdrop, DialogPanel } from '@headlessui/react';
import {
  ExclamationTriangleIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import { Skeleton } from '@/components/ui/Loading';
import { ISearchableEntity } from '../../../gql/types';
import useAuth from '../../Auth/useAuth';
import useGlobalSearch from '../hooks/useGlobalSearch';
import { useSearch } from '../SearchContext';
import { getSearchResultView, searchEntities } from '../utils/searchEntities';

const MIN_QUERY_LENGTH = 2;
const SEARCH_DELAY = 300;

const quickNavItems = [
  { labelId: 'products', defaultLabel: 'Products', type: 'PRODUCT' },
  { labelId: 'orders', defaultLabel: 'Orders', type: 'ORDER' },
  { labelId: 'users', defaultLabel: 'Users', type: 'USER' },
  { labelId: 'assortments', defaultLabel: 'Assortments', type: 'ASSORTMENT' },
];

const LoadingSkeleton = () => (
  <div className="space-y-3 px-4 py-2">
    {Array.from({ length: 4 }).map((_, i) => (
      <div key={i} className="flex items-center gap-3">
        <Skeleton className="h-8 w-8" />
        <Skeleton className="h-4 flex-1" />
        <Skeleton className="h-5 w-14" />
      </div>
    ))}
  </div>
);

const PaletteOption = ({
  index,
  isActive,
  onSelect,
  onActivate,
  children,
}: {
  index: number;
  isActive: boolean;
  onSelect: () => void;
  onActivate: () => void;
  children: ReactNode;
}) => (
  // the input keeps the focus and handles the keyboard
  <li
    id={`search-option-${index}`}
    role="option"
    aria-selected={isActive}
    onClick={onSelect}
    onMouseEnter={onActivate}
    className={clsx(
      'flex cursor-pointer items-center px-4 py-2.5',
      isActive && 'bg-surface-raised',
    )}
  >
    {children}
  </li>
);

const CommandPalette = () => {
  const { isOpen, close, toggle } = useSearch();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [keyboardNav, setKeyboardNav] = useState(false);
  const router = useRouter();
  const { formatMessage } = useIntl();
  const { hasRole, isAdmin } = useAuth();
  const includeRestrictedEntities = isAdmin();
  const { search, clear, results, counts, loading, error } = useGlobalSearch({
    includeDraftProducts: includeRestrictedEntities,
    includeInactiveAssortments: includeRestrictedEntities,
    includeInactiveFilters: includeRestrictedEntities,
    includeGuestUsers: includeRestrictedEntities,
    includeCarts: includeRestrictedEntities,
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const searchableTypes = useMemo(
    () =>
      (Object.keys(searchEntities) as ISearchableEntity[]).filter((type) =>
        hasRole(searchEntities[type].requiredRole),
      ),
    [hasRole],
  );

  const visibleCounts = useMemo(
    () =>
      counts.filter(
        ({ type, totalCount }) =>
          totalCount > 0 && searchableTypes.includes(type),
      ),
    [counts, searchableTypes],
  );

  const optionCount = results.length + visibleCounts.length;
  const hasQuery = query.trim().length >= MIN_QUERY_LENGTH;

  const debouncedSearch = useCallback(
    (value: string) => {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        if (
          value.trim().length >= MIN_QUERY_LENGTH &&
          searchableTypes.length > 0
        ) {
          search(value, searchableTypes);
        } else {
          clear();
        }
      }, SEARCH_DELAY);
    },
    [search, clear, searchableTypes],
  );

  useEffect(() => {
    const handleShortcut = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
        event.preventDefault();
        toggle();
      }
    };
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, [toggle]);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setActiveIndex(0);
      clear();
    }
    return () => clearTimeout(debounceTimerRef.current);
  }, [isOpen, clear]);

  useEffect(() => {
    router.events.on('routeChangeStart', close);
    return () => router.events.off('routeChangeStart', close);
  }, [router, close]);

  useEffect(() => {
    if (!keyboardNav) return;
    listRef.current?.children[activeIndex]?.scrollIntoView({
      block: 'nearest',
    });
  }, [activeIndex, keyboardNav]);

  const navigate = (href: string) => {
    router.push(href);
    close();
  };

  const selectOption = (index: number) => {
    if (index < results.length) {
      navigate(getSearchResultView(results[index]).href);
      return;
    }
    const count = visibleCounts[index - results.length];
    if (count)
      navigate(
        `${searchEntities[count.type].path}?queryString=${encodeURIComponent(query)}`,
      );
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
    setActiveIndex(0);
    debouncedSearch(event.target.value);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setKeyboardNav(true);
      setActiveIndex((index) => Math.min(index + 1, optionCount - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setKeyboardNav(true);
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && optionCount > 0) {
      event.preventDefault();
      selectOption(activeIndex);
    }
  };

  const getOptionProps = (index: number) => ({
    index,
    isActive: index === activeIndex,
    onSelect: () => selectOption(index),
    onActivate: () => {
      setKeyboardNav(false);
      setActiveIndex(index);
    },
  });

  const visibleQuickNavItems = quickNavItems
    .map(({ type, ...label }) => ({ ...searchEntities[type], ...label }))
    .filter(({ requiredRole }) => hasRole(requiredRole));

  return (
    <Dialog
      open={isOpen}
      onClose={close}
      initialFocus={inputRef}
      aria-label={formatMessage({ id: 'search', defaultMessage: 'Search' })}
      className="relative z-50"
    >
      <DialogBackdrop className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm" />
      <div className="fixed inset-0 flex items-start justify-center px-4 pt-[15vh]">
        <DialogPanel className="w-full max-w-xl overflow-hidden rounded-xl bg-surface shadow-2xl ring-1 ring-border-default">
          <div className="flex items-center border-b border-border-default px-4">
            <MagnifyingGlassIcon
              className="h-5 w-5 text-text-muted"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={optionCount > 0}
              aria-controls="search-listbox"
              aria-activedescendant={
                optionCount > 0 ? `search-option-${activeIndex}` : undefined
              }
              aria-label={formatMessage({
                id: 'search',
                defaultMessage: 'Search',
              })}
              value={query}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              className="w-full border-0 bg-transparent px-3 py-4 text-sm text-text-primary placeholder:text-text-muted focus:outline-hidden focus:ring-0"
              placeholder={formatMessage({
                id: 'global_search_placeholder',
                defaultMessage: 'Search products, orders, users...',
              })}
            />
            <kbd className="hidden items-center rounded bg-surface-raised px-2 py-0.5 text-xs font-medium text-text-muted sm:inline-flex">
              ESC
            </kbd>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {error && (
              <div className="px-4 py-6 text-center" role="alert">
                <ExclamationTriangleIcon
                  className="mx-auto mb-2 h-6 w-6 text-amber-500"
                  aria-hidden="true"
                />
                <p className="text-sm text-text-muted">
                  {formatMessage({
                    id: 'global_search_error',
                    defaultMessage: 'Search failed. Please try again.',
                  })}
                </p>
              </div>
            )}

            {!error && hasQuery && results.length === 0 && loading && (
              <LoadingSkeleton />
            )}

            {!error && hasQuery && results.length === 0 && !loading && (
              <p
                className="px-4 py-8 text-center text-sm text-text-muted"
                role="status"
              >
                {formatMessage({
                  id: 'no_results_found',
                  defaultMessage: 'No results found',
                })}
              </p>
            )}

            {!error && optionCount > 0 && (
              <ul
                ref={listRef}
                id="search-listbox"
                role="listbox"
                aria-busy={loading}
                className={clsx('py-2', loading && 'opacity-60')}
              >
                {results.map((result, index) => {
                  const { entity, title, imageUrl } =
                    getSearchResultView(result);
                  return (
                    <PaletteOption
                      key={`${result.__typename}-${result._id}`}
                      {...getOptionProps(index)}
                    >
                      {imageUrl ? (
                        <ImageWithFallback
                          src={imageUrl}
                          alt=""
                          width={32}
                          height={32}
                          className="mr-3 h-8 w-8 shrink-0 rounded bg-surface-raised object-cover"
                        />
                      ) : (
                        <entity.icon
                          className="mr-3 h-5 w-5 shrink-0 text-text-muted"
                          aria-hidden="true"
                        />
                      )}
                      <span className="min-w-0 flex-1 truncate text-sm text-text-primary">
                        {title}
                      </span>
                      <span className="ml-3 rounded bg-surface-raised px-2 py-0.5 text-xs text-text-muted">
                        {formatMessage({
                          id: entity.labelId,
                          defaultMessage: entity.defaultLabel,
                        })}
                      </span>
                    </PaletteOption>
                  );
                })}
                {visibleCounts.map(({ type, totalCount }, index) => (
                  <PaletteOption
                    key={`count-${type}`}
                    {...getOptionProps(results.length + index)}
                  >
                    <span className="text-xs text-text-muted">
                      {formatMessage({
                        id: searchEntities[type].labelId,
                        defaultMessage: searchEntities[type].defaultLabel,
                      })}
                      : {totalCount}
                    </span>
                    <span className="ml-auto text-xs text-text-muted">
                      {formatMessage({ id: 'view', defaultMessage: 'View' })} →
                    </span>
                  </PaletteOption>
                ))}
              </ul>
            )}
          </div>

          {!hasQuery && !error && (
            <div className="p-4">
              <p className="mb-3 text-xs text-text-muted">
                {formatMessage({
                  id: 'global_search_hint',
                  defaultMessage: 'Type at least 2 characters to search',
                })}
              </p>
              <div className="flex flex-wrap gap-2">
                {visibleQuickNavItems.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-surface-raised px-2.5 py-1.5 text-xs text-text-secondary transition-colors hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
                  >
                    <item.icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatMessage({
                      id: item.labelId,
                      defaultMessage: item.defaultLabel,
                    })}
                  </button>
                ))}
              </div>
            </div>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
};

export default CommandPalette;
