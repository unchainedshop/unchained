import { FormattedMessage, useIntl } from 'react-intl';
import { IRoleAction } from '../../../gql/types';

import useConfirmAction from '../../modal/hooks/useConfirmAction';

import useAssortmentProducts from '../hooks/useAssortmentProducts';
import useRemoveAssortmentProduct from '../hooks/useRemoveAssortmentProduct';
import AssortmentProductForm from './AssortmentProductForm';
import AssortmentProductList from './AssortmentProductList';
import Loading from '@/components/ui/Loading';
import useReorderAssortmentProducts from '../hooks/useReorderAssortmentProducts';
import SelfDocumentingView from '../../common/components/SelfDocumentingView';
import documentationMarkup from '../../common/utils/documentationMarkup';
import useAuth from '../../Auth/useAuth';
import ReorderContext from '../../common/components/ReorderContext';

const AssortmentProducts = ({ assortmentId }) => {
  const { formatMessage } = useIntl();
  const { linkedProducts, loading } = useAssortmentProducts({ assortmentId });
  const confirmAction = useConfirmAction();
  const { hasRole } = useAuth();
  const { removeAssortmentProduct } = useRemoveAssortmentProduct();
  const { reorderAssortmentProducts } = useReorderAssortmentProducts();

  const items = linkedProducts?.map((product) => product._id);

  const onRemoveProduct = async (assortmentProductId) => {
    await confirmAction({
      message: formatMessage({
        id: 'remove_assortment_product_confirmation',
        defaultMessage:
          'Are you sure you want to remove this product from the assortment? The product itself is not deleted.',
      }),
      okText: formatMessage({
        id: 'remove_assortment_product',
        defaultMessage: 'Remove product',
      }),
      onConfirm: () => removeAssortmentProduct({ assortmentProductId }),
      successMessage: formatMessage({
        id: 'assortment_product_removed',
        defaultMessage: 'Product removed from the assortment',
      }),
    });
  };

  const onReorder = (ids: string[]) =>
    reorderAssortmentProducts({
      sortKeys: ids.map((id, index) => ({
        assortmentProductId: id,
        sortKey: index,
      })),
    });

  return (
    <>
      {hasRole(IRoleAction.ManageAssortments) && (
        <SelfDocumentingView
          documentationLabel={formatMessage({
            id: 'assortment_product_form_header',
            defaultMessage: 'Products',
          })}
          className="mt-2 lg:mt-5"
          documentation={
            <FormattedMessage
              id="assortment_product_form_description"
              defaultMessage="<ul> <li>Products that belong to this assortment </li>
          </ul>"
              values={documentationMarkup}
            />
          }
        >
          <AssortmentProductForm assortmentId={assortmentId} />
        </SelfDocumentingView>
      )}

      <SelfDocumentingView
        documentationLabel={formatMessage({
          id: 'assortment_products_header',
          defaultMessage: 'Assortment product',
        })}
        className="sm:mt-4"
        documentation={
          <FormattedMessage
            id="assortment_product_list_description"
            defaultMessage="<ul> <li>All products that belong to this assortment</li>
            <li> Drag and drop list items to sort products order </li>
          </ul>"
            values={documentationMarkup}
          />
        }
      >
        {/* Keep the list mounted while a refetch runs, otherwise an open row menu closes. */}
        {loading && !linkedProducts.length ? (
          <div className="ml-auto w-full md:col-span-2 my-auto">
            <Loading variant="list" />
          </div>
        ) : (
          <div className="ml-auto my-auto w-full rounded-sm shadow-sm dark:shadow-none md:col-span-2">
            <ReorderContext
              id="assortment-product"
              items={items}
              onReorder={onReorder}
            >
              <AssortmentProductList
                products={linkedProducts}
                onRemoveProduct={onRemoveProduct}
                items={items}
              />
            </ReorderContext>
          </div>
        )}
      </SelfDocumentingView>
    </>
  );
};

export default AssortmentProducts;
