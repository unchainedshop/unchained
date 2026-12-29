import { useIntl } from 'react-intl';

import BreadCrumbs from '@/components/ui/BreadCrumbs';
import ListHeader from '@/components/ui/ListHeader';
import InfiniteScroll from '../../modules/common/components/InfiniteScroll';
import Loading from '@/components/ui/Loading';
import PageHeader from '@/components/ui/PageHeader';
import QuotationList from '../../modules/quotation/components/QuotationList';
import useQuotations from '../../modules/quotation/hooks/useQuotations';

import SearchWithTags from '../../modules/common/components/SearchWithTags';
import QuotationDetailPage from './QuotationDetailPage';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import useListQuery from '../../modules/common/hooks/useListQuery';

const Quotations = () => {
  const { formatMessage } = useIntl();
  const { query, queryString, setQueryString, limit, offset, sortKeys } =
    useListQuery();

  const { quotationId } = query;

  const { quotations, quotationsCount, loading, loadMore, hasMore } =
    useQuotations({
      queryString,
      limit,
      offset,
      sort: sortKeys,
    });

  if (quotationId) return <QuotationDetailPage quotationId={quotationId} />;

  const headerText =
    quotationsCount === 1
      ? formatMessage({
          id: 'quotation_header',
          defaultMessage: '1 Quotation',
        })
      : formatMessage(
          {
            id: 'quotation_count_header',
            defaultMessage: '{count} Quotations',
          },
          { count: <AnimatedCounter value={quotationsCount} /> },
        );
  return (
    <>
      <BreadCrumbs />
      <PageHeader
        title={formatMessage(
          {
            id: 'quotation_page_title',
            defaultMessage:
              '{count, plural, one {# Quotation} other {# Quotations}}',
          },
          { count: quotationsCount },
        )}
        headerText={headerText}
      />
      <div className="min-w-full overflow-x-auto px-1">
        <ListHeader />

        <SearchWithTags
          onSearchChange={setQueryString}
          defaultSearchValue={queryString}
        >
          <InfiniteScroll
            loading={loading}
            hasMore={hasMore}
            onLoadMore={loadMore}
          >
            {loading && quotations?.length === 0 ? (
              <Loading variant="list" />
            ) : (
              <QuotationList sortable quotations={quotations} showUser />
            )}
          </InfiniteScroll>
        </SearchWithTags>
      </div>
    </>
  );
};

export default Quotations;
