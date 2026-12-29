import { FormattedMessage, useIntl } from 'react-intl';
import { IRoleAction } from '../../../gql/types';

import Loading from '@/components/ui/Loading';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useAssortmentLinks from '../hooks/useAssortmentLinks';
import useRemoveAssortmentLink from '../hooks/useRemoveAssortmentLink';
import AssortmentLinkForm from './AssortmentLinkForm';
import AssortmentLinksList from './AssortmentLinksList';
import useReorderAssortmentLink from '../hooks/useReorderAssortmentLinks';
import SelfDocumentingView from '../../common/components/SelfDocumentingView';
import documentationMarkup from '../../common/utils/documentationMarkup';
import useAuth from '../../Auth/useAuth';
import ReorderContext from '../../common/components/ReorderContext';

const AssortmentLinks = ({ assortmentId }) => {
  const { formatMessage } = useIntl();
  const confirmAction = useConfirmAction();
  const { hasRole } = useAuth();
  const { linkedAssortments, loading } = useAssortmentLinks({ assortmentId });

  const { removeAssortmentLink } = useRemoveAssortmentLink();
  const { reorderAssortmentLink } = useReorderAssortmentLink();
  const items = linkedAssortments?.map((link) => link._id);

  const onRemoveLink = async (assortmentLinkId) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_assortment_link',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this link?',
      }),
      okText: formatMessage({
        id: 'delete_link',
        defaultMessage: 'Delete link',
      }),
      onConfirm: () => removeAssortmentLink({ assortmentLinkId }),
      successMessage: formatMessage({
        id: 'assortment_link',
        defaultMessage: 'Link deleted successfully',
      }),
    });
  };

  const onReorder = (ids: string[]) =>
    reorderAssortmentLink({
      sortKeys: ids.map((id, index) => ({
        assortmentLinkId: id,
        sortKey: index,
      })),
    });

  return (
    <>
      {hasRole(IRoleAction.ManageAssortments) && (
        <SelfDocumentingView
          documentationLabel={formatMessage({
            id: 'assortment_link_form_header',
            defaultMessage: 'Child assortments',
          })}
          className="mt-2 lg:mt-5"
          documentation={
            <FormattedMessage
              id="assortment_link_form_description"
              defaultMessage="<ul> <li>Assign assortment that are direct child of this assortment </li>
          </ul>"
              values={documentationMarkup}
            />
          }
        >
          <AssortmentLinkForm assortmentId={assortmentId} />
        </SelfDocumentingView>
      )}
      <SelfDocumentingView
        documentationLabel={formatMessage({
          id: 'assortment_links_header',
          defaultMessage: 'Assortment links',
        })}
        className="sm:mt-4"
        documentation={
          <FormattedMessage
            id="assortment_link_list_description"
            defaultMessage="<ul> <li>All assortments found on the assortment relation tree</li>
            <li> Drag and drop list items to sort assortment links </li>
         <li> Parents are assortments found in the ancestors tree on any level </li>
         <li> Descendants are assortments found in the children tree on any level </li> </ul>"
            values={documentationMarkup}
          />
        }
      >
        {loading ? (
          <Loading variant="list" />
        ) : (
          <div className="ml-auto shadow-sm dark:shadow-none dark:bg-slate-800 w-full md:col-span-2 bg-white">
            <ReorderContext
              id="assortment-link"
              items={items}
              onReorder={onReorder}
            >
              <AssortmentLinksList
                currentAssortmentId={assortmentId}
                links={linkedAssortments || []}
                onRemoveLink={onRemoveLink}
                items={items}
              />
            </ReorderContext>
          </div>
        )}
      </SelfDocumentingView>
    </>
  );
};

export default AssortmentLinks;
