import { useIntl } from 'react-intl';
import { toast } from 'react-toastify';
import { IRoleAction } from '../../../gql/types';
import useAuth from '../../Auth/useAuth';
import usePublishProduct from './usePublishProduct';
import useUnPublishProduct from './useUnPublishProduct';

/** Options to publish a product or to set it back to a draft. */
const useProductStatusOptions = ({
  productId,
  status,
}: {
  productId?: string;
  status: string;
}) => {
  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const { publishProduct } = usePublishProduct();
  const { unPublishProduct } = useUnPublishProduct();
  const disable = !hasRole(IRoleAction.ManageProducts);

  const changeStatus = async (
    mutate: (variables: { productId: string }) => Promise<unknown>,
    successMessage: string,
    errorMessage: string,
  ) => {
    try {
      await mutate({ productId });
      toast.success(successMessage);
    } catch (error) {
      console.error(errorMessage, error);
      toast.error(`${errorMessage}: ${error?.message || 'Unknown error'}`);
    }
  };

  return [
    {
      id: 'published',
      title: formatMessage({ id: 'published', defaultMessage: 'Published' }),
      description: formatMessage({
        id: 'publish_product_description',
        defaultMessage:
          'Product will be searchable and is available for orders',
      }),
      selectedTitle: formatMessage({
        id: 'published',
        defaultMessage: 'Published',
      }),
      current: status === 'ACTIVE',
      disable,
      bgColor: 'green',
      onClick: () =>
        changeStatus(
          publishProduct,
          formatMessage({
            id: 'product_published',
            defaultMessage: 'Published successfully ',
          }),
          formatMessage({
            id: 'product_publish_error',
            defaultMessage: 'Failed to publish product',
          }),
        ),
    },
    {
      id: 'draft',
      title: formatMessage({ id: 'draft', defaultMessage: 'Draft' }),
      description: formatMessage({
        id: 'draft_product_description',
        defaultMessage:
          'Product will not be discoverable and can not be ordered',
      }),
      selectedTitle: formatMessage({
        id: 'not_published',
        defaultMessage: 'Not published',
      }),
      current: status === 'DRAFT',
      disable,
      bgColor: 'amber',
      onClick: () =>
        changeStatus(
          unPublishProduct,
          formatMessage({
            id: 'product_drafted',
            defaultMessage: 'Drafted successfully ',
          }),
          formatMessage({
            id: 'product_unpublish_error',
            defaultMessage: 'Failed to unpublish product',
          }),
        ),
    },
  ];
};

export default useProductStatusOptions;
