import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import AlertMessage from '../../modal/components/AlertMessage';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useModal from '../../modal/hooks/useModal';
import useRemoveProduct from './useRemoveProduct';

/**
 * Deletes a product after a confirmation and returns to the list. Products that
 * are still assigned to a configurable or bundle product can't be deleted.
 */
const useDeleteProduct = () => {
  const { formatMessage } = useIntl();
  const router = useRouter();
  const { setModal } = useModal();
  const confirmAction = useConfirmAction();
  const { removeProduct } = useRemoveProduct();

  return async (product: {
    _id?: string;
    proxies?: { __typename?: string }[];
  }) => {
    if (product.proxies?.length) {
      await setModal(
        <AlertMessage
          headerText={formatMessage({
            id: 'product_delete_blocked_header',
            defaultMessage: 'Remove links before deleting',
          })}
          message={
            <span className="block space-y-2">
              <span className="block">
                {formatMessage({
                  id: 'product_delete_blocked_intro',
                  defaultMessage:
                    'This product is linked to the following product types:',
                })}
              </span>
              <span className="block text-text-secondary">
                {product.proxies
                  .map(({ __typename }) => __typename.replace('Product', ''))
                  .join(', ')}
              </span>
              <span className="block">
                {formatMessage({
                  id: 'product_delete_blocked_action',
                  defaultMessage:
                    'Please unlink it before trying to delete it.',
                })}
              </span>
            </span>
          }
          buttonText={formatMessage({ id: 'ok', defaultMessage: 'Ok' })}
          onOkClick={() => setModal(null)}
        />,
      );
      return;
    }

    await confirmAction({
      message: formatMessage({
        id: 'delete_product_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it and it is nonreversible. Are you sure you want to delete this product?',
      }),
      onConfirm: () => removeProduct({ productId: product._id }),
      successMessage: formatMessage({
        id: 'product_deleted_success',
        defaultMessage: 'Deleted successfully',
      }),
      onSuccess: () => router.push('/products'),
    });
  };
};

export default useDeleteProduct;
