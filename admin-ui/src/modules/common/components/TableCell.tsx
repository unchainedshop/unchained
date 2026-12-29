import {
  ChevronDownIcon,
  ChevronUpDownIcon,
  ChevronUpIcon,
} from '@heroicons/react/20/solid';
import clsx from 'clsx';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import { getSortKeys, normalizeQuery } from '../utils/utils';

const NEXT_DIRECTION = { ASC: 'DESC', DESC: null };
const ARIA_SORT = { ASC: 'ascending', DESC: 'descending' } as const;

const SortButton = ({ onSort, sortDirection }) => {
  const { formatMessage } = useIntl();
  const Icon =
    { ASC: ChevronUpIcon, DESC: ChevronDownIcon }[sortDirection] ||
    ChevronUpDownIcon;
  const label = formatMessage({
    id: 'change_sort_order',
    defaultMessage: 'Change sort order',
  });

  return (
    <button
      type="button"
      onClick={onSort}
      aria-label={label}
      title={label}
      className="ml-2 rounded-sm text-text-secondary hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
};

const TableCell = ({
  className = '',
  header = false,
  enablesort = false,
  children,
  sortKey = null,
  defaultSortDirection = null,
  ...props
}) => {
  const router = useRouter();
  const sortKeys = getSortKeys(router.query?.sort);

  const sortDirection = Object.keys(sortKeys).length
    ? sortKeys[sortKey]
    : defaultSortDirection;
  const isSortable = header && enablesort && sortKey;

  // none -> ascending -> descending -> none, the other sorted columns are kept
  const onSort = () => {
    const direction = sortKeys[sortKey];
    const nextDirection = direction ? NEXT_DIRECTION[direction] : 'ASC';
    const { [sortKey]: _previous, ...otherSortKeys } = sortKeys as any;
    const nextSortKeys = nextDirection
      ? { ...sortKeys, [sortKey]: nextDirection }
      : otherSortKeys;

    const sort = Object.entries(nextSortKeys)
      .map((entry) => entry.join('_'))
      .join(',');
    const { sort: _currentSort, ...rest } = router.query;
    router.push({
      query: sort ? normalizeQuery(rest, sort, 'sort') : normalizeQuery(rest),
    });
  };

  const Td = header ? 'th' : 'td';
  return (
    <Td
      aria-sort={isSortable ? (ARIA_SORT[sortDirection] ?? 'none') : undefined}
      className={clsx(
        header
          ? 'px-4 py-3 text-left text-text-muted'
          : 'whitespace-nowrap px-4 py-3 text-text-muted border-b border-border-subtle last:border-b-0 sm:border-b-0 text-left flex items-center sm:table-cell',
        className,
      )}
      {...props}
    >
      <div className="flex items-center">
        {children}

        {isSortable && (
          <SortButton onSort={onSort} sortDirection={sortDirection} />
        )}
      </div>
    </Td>
  );
};

export default TableCell;
