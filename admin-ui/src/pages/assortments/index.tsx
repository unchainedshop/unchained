import { useIntl } from 'react-intl';
import { IRoleAction } from '../../gql/types';

import BreadCrumbs from '@/components/ui/BreadCrumbs';
import ListHeader from '@/components/ui/ListHeader';
import PageHeader from '@/components/ui/PageHeader';
import Toggle from '@/components/ui/Toggle';

import useAuth from '../../modules/Auth/useAuth';
import AssortmentGraphView from '../../modules/assortment/components/AssortmentGraphView';
import AssortmentListView from '../../modules/assortment/components/AssortmentListView';

import SearchWithTags from '../../modules/common/components/SearchWithTags';
import useAssortmentsCount from '../../modules/assortment/hooks/useAssortmentsCount';
import AssortmentDetailPage from './AssortmentDetailPage';
import LocaleWrapper from '../../modules/common/components/LocaleWrapper';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import useApp from '../../modules/common/hooks/useApp';
import AssortmentExport from '../../modules/assortment/components/AssortmentExport';
import AssortmentImport from '../../modules/assortment/components/AssortmentImport';
import useListQuery from '../../modules/common/hooks/useListQuery';

const GetCurrentView = ({
  options,
  queryString,
  onSearchChange,
  defaultSearchValue,
  availableTagOptions,
}) => {
  const { graph, ...rest } = options;
  return (
    <SearchWithTags
      onSearchChange={onSearchChange}
      defaultSearchValue={defaultSearchValue}
      showTagFilter
      availableTagOptions={availableTagOptions}
    >
      <LocaleWrapper onlyFull>
        {graph === 'true' ? (
          <AssortmentGraphView options={rest} />
        ) : (
          <AssortmentListView
            options={rest}
            queryString={queryString}
            sortable
            availableTagOptions={availableTagOptions}
          />
        )}
      </LocaleWrapper>
    </SearchWithTags>
  );
};

const AssortmentsView = () => {
  const { formatMessage } = useIntl();
  const { shopInfo } = useApp();

  const { hasRole } = useAuth();
  const {
    query,
    push,
    queryString,
    setQueryString,
    limit,
    offset,
    tags,
    includeInactive,
  } = useListQuery();
  const includeLeaves = query?.includeLeaves === 'true';
  const graph = query?.viewGraph || false;
  const slug = query?.slug || '';
  const sort = query?.sort || '';

  const { assortmentSlug } = query;
  const { assortmentsCount } = useAssortmentsCount({
    includeInactive,
    includeLeaves,
    queryString,
    tags,
  });
  const onViewGraph = () => {
    if (query.viewGraph) {
      push('/assortments');
    } else {
      push({
        query: {
          ...query,
          viewGraph: true,
        },
      });
    }
  };
  if (assortmentSlug)
    return <AssortmentDetailPage assortmentSlug={assortmentSlug} />;
  const headerText =
    assortmentsCount === 1
      ? formatMessage({
          id: 'assortments_header',
          defaultMessage: '1 Assortment',
        })
      : formatMessage(
          {
            id: 'assortments_count_header',
            defaultMessage: '{count} Assortments',
          },
          { count: <AnimatedCounter value={assortmentsCount} /> },
        );
  return (
    <>
      <BreadCrumbs />
      <PageHeader
        title={formatMessage(
          {
            id: 'assortments_page_title',
            defaultMessage:
              '{count, plural, one {# Assortment} other {# Assortments}}',
          },
          { count: assortmentsCount },
        )}
        headerText={headerText}
        addPath={hasRole(IRoleAction.ManageAssortments) && '/assortments/new'}
        addButtonText={formatMessage({
          id: 'add_assortment',
          defaultMessage: 'Add Assortment',
        })}
      >
        <AssortmentExport
          includeInactive={includeInactive}
          includeLeaves={includeLeaves}
          queryString={queryString}
          tags={tags}
        />
        <AssortmentImport />
      </PageHeader>
      <div>
        <ListHeader>
          <div className="lg:flex gap-5">
            <Toggle
              toggleKey="includeInactive"
              toggleText={formatMessage({
                id: 'include_inactive',
                defaultMessage: 'Include inactive',
              })}
              active={includeInactive}
            />
            <Toggle
              toggleKey="includeLeaves"
              toggleText={formatMessage({
                id: 'include_leaf',
                defaultMessage: 'Include leafs',
                description: 'Assortment children',
              })}
            />
            <Toggle
              toggleKey="viewGraph"
              toggleText={formatMessage({
                id: 'display_as_graph',
                defaultMessage: 'Display as Graph',
              })}
              onToggle={onViewGraph}
            />
          </div>
        </ListHeader>
        <GetCurrentView
          availableTagOptions={(
            shopInfo?.adminUiConfig?.assortmentTags || []
          ).map((tag) => ({ value: tag, label: tag }))}
          queryString={queryString}
          onSearchChange={setQueryString}
          defaultSearchValue={queryString}
          options={{
            graph,
            includeInactive,
            includeLeaves,
            slug,
            tags,
            limit,
            offset,
            sort,
          }}
        />
      </div>
    </>
  );
};

export default AssortmentsView;
