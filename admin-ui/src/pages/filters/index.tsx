import { useIntl } from 'react-intl';
import { IRoleAction } from '../../gql/types';

import BreadCrumbs from '@/components/ui/BreadCrumbs';
import ListHeader from '@/components/ui/ListHeader';
import PageHeader from '@/components/ui/PageHeader';
import Toggle from '@/components/ui/Toggle';
import FilterList from '../../modules/filter/components/FilterList';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import useRemoveFilter from '../../modules/filter/hooks/useRemoveFilter';
import useAuth from '../../modules/Auth/useAuth';
import SearchWithTags from '../../modules/common/components/SearchWithTags';
import useFiltersCount from '../../modules/filter/hooks/useFiltersCount';
import FilterDetailPage from './FilterDetailPage';
import LocaleWrapper from '../../modules/common/components/LocaleWrapper';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import FilterExport from '../../modules/filter/components/FilterExport';
import FilterImport from '../../modules/filter/components/FilterImport';
import useListQuery from '../../modules/common/hooks/useListQuery';

const FiltersListView = () => {
  const {
    query,
    queryString,
    setQueryString,
    limit,
    offset,
    sortKeys,
    includeInactive,
  } = useListQuery();
  const { hasRole } = useAuth();
  const confirmAction = useConfirmAction();
  const { removeFilter } = useRemoveFilter();

  const { filterId } = query;
  const { filtersCount } = useFiltersCount({
    queryString,
    includeInactive,
  });

  const { formatMessage } = useIntl();

  const onRemoveFilter = async (filterId) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_filter_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this filter? ',
      }),
      okText: formatMessage({
        id: 'delete_filter',
        defaultMessage: 'Delete filter',
      }),
      onConfirm: () => removeFilter({ filterId }),
      successMessage: formatMessage({
        id: 'filter_deleted',
        defaultMessage: 'Filter deleted successfully',
      }),
    });
  };

  if (filterId) return <FilterDetailPage filterId={filterId} />;

  const headerText =
    filtersCount === 1
      ? formatMessage({
          id: 'filter_header',
          defaultMessage: '1 Filter',
        })
      : formatMessage(
          {
            id: 'filter_count_header',
            defaultMessage: '{count} Filters',
          },
          { count: <AnimatedCounter value={filtersCount} /> },
        );
  return (
    <>
      <BreadCrumbs />
      <div className="w-full">
        <PageHeader
          title={formatMessage(
            {
              id: 'filter_page_title',
              defaultMessage:
                '{count, plural, one {# Filter} other {# Filters}}',
            },
            { count: filtersCount },
          )}
          headerText={headerText}
          addPath={hasRole(IRoleAction.ManageFilters) && '/filters/new'}
          addButtonText={formatMessage({
            id: 'add_filter',
            defaultMessage: 'Add Filter',
          })}
        >
          <FilterExport
            queryString={queryString}
            includeInactive={includeInactive}
          />
          <FilterImport />
        </PageHeader>
      </div>

      <div className="min-w-full overflow-x-auto px-1">
        <ListHeader>
          <Toggle
            toggleText={formatMessage({
              id: 'include_inactive',
              defaultMessage: 'Include inactive',
            })}
            toggleKey="includeInactive"
            active={includeInactive}
          />
        </ListHeader>

        <SearchWithTags
          onSearchChange={setQueryString}
          defaultSearchValue={queryString}
        >
          <LocaleWrapper onlyFull>
            <FilterList
              onRemoveFilter={onRemoveFilter}
              {...{ queryString, limit, includeInactive, offset, sortKeys }}
            />
          </LocaleWrapper>
        </SearchWithTags>
      </div>
    </>
  );
};

export default FiltersListView;
