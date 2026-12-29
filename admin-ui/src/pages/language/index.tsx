import { useIntl } from 'react-intl';
import { IRoleAction } from '../../gql/types';

import useLanguages from '../../modules/language/hooks/useLanguages';
import LanguageList from '../../modules/language/components/LanguageList';
import useRemoveLanguage from '../../modules/language/hooks/useRemoveLanguage';
import PageHeader from '@/components/ui/PageHeader';
import BreadCrumbs from '@/components/ui/BreadCrumbs';
import ListHeader from '@/components/ui/ListHeader';
import Toggle from '@/components/ui/Toggle';
import InfiniteScroll from '../../modules/common/components/InfiniteScroll';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import Loading from '@/components/ui/Loading';
import useAuth from '../../modules/Auth/useAuth';
import SearchWithTags from '../../modules/common/components/SearchWithTags';
import LanguageDetailPage from './LanguageDetailPage';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import InfoTextBanner from '@/components/ui/InfoTextBanner';
import useListQuery from '../../modules/common/hooks/useListQuery';

const Languages = () => {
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
  const { languageId } = query;

  const { languages, languagesCount, loading, loadMore, hasMore } =
    useLanguages({
      queryString,
      limit,
      includeInactive,
      offset,
      sort: sortKeys,
    });

  const confirmAction = useConfirmAction();
  const { removeLanguage } = useRemoveLanguage();

  if (languageId) return <LanguageDetailPage languageId={languageId} />;
  const onRemoveLanguage = async (languageId) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_language_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this language? ',
      }),
      okText: formatMessage({
        id: 'delete_language',
        defaultMessage: 'Delete language',
      }),
      onConfirm: () => removeLanguage({ languageId }),
      successMessage: formatMessage({
        id: 'language_deleted',
        defaultMessage: 'Language deleted successfully',
      }),
    });
  };

  const headerText =
    languagesCount === 1
      ? formatMessage({
          id: 'language_header',
          defaultMessage: '1 Language',
        })
      : formatMessage(
          {
            id: 'language_count_header',
            defaultMessage: '{count} Languages',
          },
          { count: <AnimatedCounter value={languagesCount} /> },
        );

  return (
    <>
      <BreadCrumbs />
      <InfoTextBanner
        title={formatMessage({
          id: 'default_language_info_title',
          defaultMessage: 'About base language',
        })}
        description={formatMessage({
          id: 'default_language_info_description',
          defaultMessage:
            "If you support multiple languages, please set the base language by adjusting the environment variable UNCHAINED_LANG, for ex. UNCHAINED_LANG=en. That way, Unchained knows what localization needs to be sent if the user agent's language is unknown",
        })}
      />
      <PageHeader
        title={formatMessage(
          {
            id: 'language_page_title',
            defaultMessage:
              '{count, plural, one {# Language} other {# Languages}}',
          },
          { count: languagesCount },
        )}
        headerText={headerText}
        addPath={hasRole(IRoleAction.ManageLanguages) && '/language/new'}
        addButtonText={formatMessage({
          id: 'add_language',
          defaultMessage: 'Add Language',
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
            {loading && languages?.length === 0 ? (
              <Loading variant="list" />
            ) : (
              <LanguageList
                sortable
                languages={languages}
                onRemoveLanguage={onRemoveLanguage}
              />
            )}
          </InfiniteScroll>
        </SearchWithTags>
      </div>
    </>
  );
};

export default Languages;
