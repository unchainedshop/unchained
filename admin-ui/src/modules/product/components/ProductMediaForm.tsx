import { useIntl } from 'react-intl';
import { IRoleAction } from '../../../gql/types';

import { toast } from 'react-toastify';
import MediaUploader from '../../common/components/MediaUploader';
import useAddProductMedia from '../hooks/useAddProductMedia';
import useProductMedia from '../hooks/useProductMedia';

import ProductMediaList from './ProductMediaList';
import useReOrderProductMedia from '../hooks/useReOrderProductMedia';
import useAuth from '../../Auth/useAuth';
import ReorderContext from '../../common/components/ReorderContext';

const ProductMediaForm = ({
  productId,
  addMedia = null,
  reorderMedia = null,
  removeMedia = null,
}) => {
  const { productMedia } = useProductMedia({ productId });
  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const { addProductMedia } = useAddProductMedia();
  const { reOrderProductMedia } = useReOrderProductMedia();
  const items = productMedia?.map((media) => media._id);

  const onAddMedia = async (media) => {
    try {
      await (addMedia ?? addProductMedia)({ productId, media });
      toast.success(
        formatMessage({
          id: 'product_media_upload',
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

  const onReorder = (ids: string[]) =>
    (reorderMedia ?? reOrderProductMedia)({
      sortKeys: ids.map((id, index) => ({
        productMediaId: id,
        sortKey: index,
      })),
    });

  return (
    <div className="mx-auto mt-5 space-y-5 lg:space-y-0 max-w-full py-6 lg:grid lg:grid-cols-12 lg:gap-4">
      {hasRole(IRoleAction.ManageProducts) && (
        <div className="mx-auto w-full px-6 lg:col-span-6 lg:col-start-1">
          <MediaUploader onlyDragAndDrop addMedia={onAddMedia} />
        </div>
      )}

      <ReorderContext items={items} onReorder={onReorder}>
        <ProductMediaList
          medias={productMedia}
          items={items}
          removeMedia={removeMedia}
        />
      </ReorderContext>
    </div>
  );
};

export default ProductMediaForm;
