import { useIntl } from 'react-intl';
import { IRoleAction } from '../../gql/types';

import BreadCrumbs from '@/components/ui/BreadCrumbs';
import ListHeader from '@/components/ui/ListHeader';
import InfiniteScroll from '../../modules/common/components/InfiniteScroll';
import Loading from '@/components/ui/Loading';
import PageHeader from '@/components/ui/PageHeader';
import Toggle from '@/components/ui/Toggle';

import CountryList from '../../modules/country/components/CountryList';
import useCountries from '../../modules/country/hooks/useCountries';

import useRemoveCountry from '../../modules/country/hooks/useRemoveCountry';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';

import useAuth from '../../modules/Auth/useAuth';
import SearchWithTags from '../../modules/common/components/SearchWithTags';
import CountryDetailPage from './CountryDetailPage';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import InfoTextBanner from '@/components/ui/InfoTextBanner';
import useListQuery from '../../modules/common/hooks/useListQuery';

const Country = () => {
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

  const { countryId } = query;

  const { countries, countriesCount, loading, loadMore, hasMore } =
    useCountries({
      queryString,
      limit,
      includeInactive,
      offset,
      sort: sortKeys,
    });

  const confirmAction = useConfirmAction();
  const { removeCountry } = useRemoveCountry();

  const onRemoveCountry = async (countryId) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_country_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this country? ',
      }),
      okText: formatMessage({
        id: 'delete_country',
        defaultMessage: 'Delete country',
      }),
      onConfirm: () => removeCountry({ countryId }),
      successMessage: formatMessage({
        id: 'country_deleted',
        defaultMessage: 'Country deleted successfully',
      }),
    });
  };

  if (countryId) return <CountryDetailPage countryId={countryId} />;

  const headerText =
    countriesCount === 1
      ? formatMessage({
          id: 'country_header',
          defaultMessage: '1 Country',
        })
      : formatMessage(
          {
            id: 'country_count_header',
            defaultMessage: '{count} Countries',
          },
          { count: <AnimatedCounter value={countriesCount} /> },
        );

  return (
    <>
      <BreadCrumbs />
      <InfoTextBanner
        title={formatMessage({
          id: 'default_country_info_title',
          defaultMessage: 'About base country',
        })}
        description={formatMessage({
          id: 'default_country_info_description',
          defaultMessage:
            'If you support multiple countries, please set the base country by adjusting the environment variable UNCHAINED_COUNTRY, for ex. UNCHAINED_COUNTRY=ch. That way, Unchained knows what localization needs to be sent if it can not determine country from user agent set header',
        })}
      />
      <PageHeader
        title={formatMessage(
          {
            id: 'countries_page_title',
            defaultMessage:
              '{count, plural, one {# Country} other {# Countries}}',
          },
          { count: countriesCount },
        )}
        headerText={headerText}
        addPath={hasRole(IRoleAction.ManageCountries) && '/country/new'}
        addButtonText={formatMessage({
          id: 'add_country',
          defaultMessage: 'Add Country',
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
            {loading && countries?.length === 0 ? (
              <Loading variant="list" />
            ) : (
              <CountryList
                sortable
                countries={countries}
                onRemoveCountry={onRemoveCountry}
              />
            )}
          </InfiniteScroll>
        </SearchWithTags>
      </div>
    </>
  );
};

export default Country;
