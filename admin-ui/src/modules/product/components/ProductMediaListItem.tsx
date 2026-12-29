import React, { useState } from 'react';
import { IRoleAction } from '../../../gql/types';

import MediaListItem from '../../common/components/MediaListItem';
import useTranslatedProductMediaTexts from '../hooks/useTranslatedProductMediaTexts';
import useUpdateProductMediaTexts from '../hooks/useUpdateProductMediaTexts';
import useApp from '../../common/hooks/useApp';
import useAuth from '../../Auth/useAuth';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useRemoveProductMedia from '../hooks/useRemoveProductMedia';
import { useIntl } from 'react-intl';

const ProductMediaListItem = ({ media, id, removeMedia = null }) => {
  const confirmAction = useConfirmAction();
  const { removeProductMedia } = useRemoveProductMedia();
  const { formatMessage } = useIntl();
  const { selectedLocale } = useApp();
  const { updateProductMediaTexts } = useUpdateProductMediaTexts();
  const [isEditing, setIsEditing] = useState(false);
  const { hasRole } = useAuth();
  const { translatedMediaTexts } = useTranslatedProductMediaTexts({
    productMediaId: media._id,
  });
  const mediaText =
    translatedMediaTexts?.find((text) => text.locale === selectedLocale) || {};

  const onDelete = async (productMediaId) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_product_media_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this media? ',
      }),
      okText: formatMessage({
        id: 'delete_product_media',
        defaultMessage: 'Delete media',
      }),
      onConfirm: () => (removeMedia ?? removeProductMedia)({ productMediaId }),
      successMessage: formatMessage({
        id: 'product_media_deleted',
        defaultMessage: 'Media deleted successfully',
      }),
    });
  };

  const onUpdateMediaText = async ({ title, subtitle }) => {
    await updateProductMediaTexts({
      productMediaId: media._id,
      texts: [
        {
          title,
          locale: selectedLocale,
          subtitle,
        },
      ],
    });
    setIsEditing(false);
    return true;
  };

  return (
    <MediaListItem
      id={id}
      media={media}
      mediaText={mediaText}
      isEdit={isEditing}
      onDelete={hasRole(IRoleAction.ManageProducts) ? onDelete : undefined}
      onEdit={hasRole(IRoleAction.ManageProducts) ? setIsEditing : undefined}
      onUpdate={
        hasRole(IRoleAction.ManageProducts) ? onUpdateMediaText : undefined
      }
    />
  );
};

export default ProductMediaListItem;
