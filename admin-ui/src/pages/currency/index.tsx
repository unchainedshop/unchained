import { useIntl } from 'react-intl';
import { IRoleAction } from '../../gql/types';

import CurrencyList from '../../modules/currency/components/CurrencyList';
import useCurrencies from '../../modules/currency/hooks/useCurrencies';
import useRemoveCurrency from '../../modules/currency/hooks/useRemoveCurrency';
import BreadCrumbs from '@/components/ui/BreadCrumbs';
import PageHeader from '@/components/ui/PageHeader';
import ListHeader from '@/components/ui/ListHeader';
import Toggle from '@/components/ui/Toggle';
import InfiniteScroll from '../../modules/common/components/InfiniteScroll';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import Loading from '@/components/ui/Loading';
import useAuth from '../../modules/Auth/useAuth';
import SearchWithTags from '../../modules/common/components/SearchWithTags';
import CurrencyDetailPage from './CurrencyDetailPage';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import InfoTextBanner from '@/components/ui/InfoTextBanner';
import useListQuery from '../../modules/common/hooks/useListQuery';

const Currencies = () => {
  const { formatMessage } = useIntl();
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

  const { currencyId } = query;

  const { currencies, currenciesCount, loading, loadMore, hasMore } =
    useCurrencies({
      queryString,
      limit,
      offset,
      includeInactive,
      sort: sortKeys,
    });

  const confirmAction = useConfirmAction();
  const { removeCurrency } = useRemoveCurrency();

  const onRemove = async (currencyId) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_currency_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this currency? ',
      }),
      okText: formatMessage({
        id: 'delete_currency',
        defaultMessage: 'Delete currency',
      }),
      onConfirm: () => removeCurrency({ currencyId }),
      successMessage: formatMessage({
        id: 'currency_deleted',
        defaultMessage: 'Currency deleted successfully',
      }),
    });
  };

  if (currencyId) return <CurrencyDetailPage currencyId={currencyId} />;

  const headerText =
    currenciesCount === 1
      ? formatMessage({
          id: 'currency_header',
          defaultMessage: '1 Currency',
        })
      : formatMessage(
          {
            id: 'currency_count_header',
            defaultMessage: '{count} Currencies',
          },
          { count: <AnimatedCounter value={currenciesCount} /> },
        );
  return (
    <>
      <BreadCrumbs />
      <InfoTextBanner
        title={formatMessage({
          id: 'default_currency_info_title',
          defaultMessage: 'About base currency',
        })}
        description={formatMessage({
          id: 'default_currency_info_description',
          defaultMessage:
            'Please set the base currency by adjusting the environment variable UNCHAINED_CURRENCY, for ex. UNCHAINED_CURRENCY=CHF. That way, Unchained knows what currency to use as a fallback if it is unable to determine it from context',
        })}
      />
      <PageHeader
        title={formatMessage(
          {
            id: 'currencies_page_title',
            defaultMessage:
              '{count, plural, one {# Currency} other {# Currencies}}',
          },
          { count: currenciesCount },
        )}
        headerText={headerText}
        addPath={hasRole(IRoleAction.ManageCurrencies) && '/currency/new'}
        addButtonText={formatMessage({
          id: 'add_currency',
          defaultMessage: 'Add Currency',
        })}
      />
      <div className="min-w-full overflow-x-auto px-1">
        <ListHeader>
          <Toggle
            toggleText={formatMessage({
              id: 'show_inactive',
              defaultMessage: 'Show Inactive',
            })}
            toggleKey="includeInactive"
            active={includeInactive}
          />
        </ListHeader>

        <SearchWithTags
          onSearchChange={setQueryString}
          defaultSearchValue={queryString}
        >
          <InfiniteScroll
            loading={loading}
            hasMore={hasMore}
            onLoadMore={loadMore}
          >
            {loading && currencies?.length === 0 ? (
              <Loading variant="list" />
            ) : (
              <CurrencyList
                currencies={currencies}
                onRemoveCurrency={onRemove}
                sortable
              />
            )}
          </InfiniteScroll>
        </SearchWithTags>
      </div>
    </>
  );
};

export default Currencies;
