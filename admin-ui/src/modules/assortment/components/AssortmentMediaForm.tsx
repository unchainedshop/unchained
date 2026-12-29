import React from 'react';
import { IRoleAction } from '../../../gql/types';

import { useIntl } from 'react-intl';
import { toast } from 'react-toastify';
import MediaUploader from '../../common/components/MediaUploader';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useAddAssortmentMedia from '../hooks/useAddAssortmentMedia';

import useAssortmentMedia from '../hooks/useAssortmentMedia';
import useRemoveAssortmentMedia from '../hooks/useRemoveAssortmentMedia';
import useReorderAssortmentMedia from '../hooks/useReorderAssortmentMedia';
import AssortmentMediaList from './AssortmentMediaList';
import useAuth from '../../Auth/useAuth';
import ReorderContext from '../../common/components/ReorderContext';
const AssortmentMediaForm = ({ assortmentId }) => {
  const { assortmentMedia, loading, error } = useAssortmentMedia({
    assortmentId,
  });
  const { formatMessage } = useIntl();
  const confirmAction = useConfirmAction();
  const { hasRole } = useAuth();
  const { removeAssortmentMedia } = useRemoveAssortmentMedia();
  const { reorderAssortmentMedia } = useReorderAssortmentMedia();
  const { addAssortmentMedia } = useAddAssortmentMedia();

  const items = (assortmentMedia || []).map((media) => media._id);

  if (loading) {
    return (
      <div className="mx-auto mt-5 max-w-full bg-surface py-6 shadow-sm dark:shadow-none lg:rounded-sm">
        <div className="flex items-center justify-center p-8">
          <div className="text-text-muted">
            {formatMessage({
              id: 'loading_media',
              defaultMessage: 'Loading media...',
            })}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto mt-5 max-w-full bg-surface py-6 shadow-sm dark:shadow-none lg:rounded-sm">
        <div className="flex items-center justify-center p-8">
          <div className="text-rose-500">
            {formatMessage({
              id: 'error_loading_media',
              defaultMessage: 'Error loading media: ',
            })}{' '}
            {error.message}
          </div>
        </div>
      </div>
    );
  }

  const onAddMedia = async (media) => {
    try {
      await addAssortmentMedia({ assortmentId, media });
      toast.success(
        formatMessage({
          id: 'assortment_media_upload',
          defaultMessage: 'Media uploaded successfully',
        }),
      );
    } catch (err) {
      toast.error(
        formatMessage({
          id: 'fail_upload',
          defaultMessage: 'Media upload failed',
        }),
      );
    }
  };

  const onRemoveMedia = async (assortmentMediaId) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_assortment_media_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this media?',
      }),
      okText: formatMessage({
        id: 'delete_assortment_media',
        defaultMessage: 'Delete media',
      }),
      onConfirm: () => removeAssortmentMedia({ assortmentMediaId }),
      successMessage: formatMessage({
        id: 'assortment_media_deleted',
        defaultMessage: 'Media deleted successfully',
      }),
    });
  };

  const onReorder = (ids: string[]) =>
    reorderAssortmentMedia({
      sortKeys: ids.map((id, index) => ({
        assortmentMediaId: id,
        sortKey: index,
      })),
    });

  return (
    <div className="mx-auto mt-5 max-w-full py-6 grid lg:grid-cols-12 gap-5">
      {hasRole(IRoleAction.ManageAssortments) && (
        <div className="lg:col-span-6">
          <MediaUploader onlyDragAndDrop addMedia={onAddMedia} />
        </div>
      )}

      <div className="lg:col-span-6">
        <ReorderContext
          id="assortment-media"
          items={items}
          onReorder={onReorder}
        >
          <AssortmentMediaList
            medias={assortmentMedia}
            onDeleteMedia={onRemoveMedia}
            items={items}
          />
        </ReorderContext>
      </div>
    </div>
  );
};

export default AssortmentMediaForm;
