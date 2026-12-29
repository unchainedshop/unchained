import { FormattedMessage, useIntl } from 'react-intl';
import { IRoleAction } from '../../../gql/types';

import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useAssortmentFilters from '../hooks/useAssortmentFilters';
import useRemoveAssortmentFilter from '../hooks/useRemoveAssortmentFilter';
import AssortmentFiltersList from './AssortmentFiltersList';
import AssortmentFiltersForm from './AssortmentFiltersForm';
import Loading from '@/components/ui/Loading';
import useReorderAssortmentFilters from '../hooks/useReorderAssortmentFilters';
import SelfDocumentingView from '../../common/components/SelfDocumentingView';
import documentationMarkup from '../../common/utils/documentationMarkup';
import useAuth from '../../Auth/useAuth';
import ReorderContext from '../../common/components/ReorderContext';

const AssortmentFilters = ({ assortmentId }) => {
  const { formatMessage } = useIntl();
  const { assortmentFilters, loading } = useAssortmentFilters({ assortmentId });
  const confirmAction = useConfirmAction();
  const { hasRole } = useAuth();
  const { removeAssortmentFilter } = useRemoveAssortmentFilter();
  const { reorderAssortmentFilters } = useReorderAssortmentFilters();

  const items = assortmentFilters?.map((filter) => filter._id);

  const onRemoveFilter = async (assortmentFilterId) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_assortment_filter_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to remove this filter from the assortment?',
      }),
      okText: formatMessage({
        id: 'delete_filter',
        defaultMessage: 'Delete filter',
      }),
      onConfirm: () => removeAssortmentFilter({ assortmentFilterId }),
      successMessage: formatMessage({
        id: 'assortment_filter_deleted',
        defaultMessage: 'Assortment filter deleted successfully',
      }),
    });
  };

  const onReorder = (ids: string[]) =>
    reorderAssortmentFilters({
      sortKeys: ids.map((id, index) => ({
        assortmentFilterId: id,
        sortKey: index,
      })),
    });

  return (
    <>
      {hasRole(IRoleAction.ManageAssortments) && (
        <SelfDocumentingView
          documentationLabel={formatMessage({
            id: 'assortment_filters_form_header',
            defaultMessage: 'Filters',
          })}
          className="mt-2 lg:mt-5"
          documentation={
            <FormattedMessage
              id="assortment_filter_form_description"
              defaultMessage="<ul> <li>Assign filters that will be applied for the assortment </li>
      </ul>"
              values={documentationMarkup}
            />
          }
        >
          <AssortmentFiltersForm assortmentId={assortmentId} />
        </SelfDocumentingView>
      )}
      <SelfDocumentingView
        documentationLabel={formatMessage({
          id: 'assortment_filters_header',
          defaultMessage: 'Assortment filters',
        })}
        className="sm:mt-4"
        documentation={
          <FormattedMessage
            id="assortment_filter_list_description"
            defaultMessage="<ul> <li>All filters that are applied when searching for this assortment </li>
            <li> Drag and drop list items to sort filters order </li>
          </ul>"
            values={documentationMarkup}
          />
        }
      >
        {loading ? (
          <div className="ml-auto shadow-sm dark:shadow-none w-full md:col-span-2">
            <Loading variant="list" />
          </div>
        ) : (
          <div className="ml-auto shadow-sm dark:shadow-none w-full md:col-span-2 bg-surface">
            <ReorderContext
              id="assortment-filter"
              items={items}
              onReorder={onReorder}
            >
              <AssortmentFiltersList
                filters={assortmentFilters}
                onRemoveFilter={onRemoveFilter}
                items={items}
              />
            </ReorderContext>
          </div>
        )}
      </SelfDocumentingView>
    </>
  );
};

export default AssortmentFilters;
