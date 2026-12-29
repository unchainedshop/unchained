import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { IRoleAction, IProductDetailFragment } from '../../gql/types';
import BreadCrumbs from '@/components/ui/BreadCrumbs';
import Button from '@/components/ui/Button';
import Loading from '@/components/ui/Loading';
import PageHeader from '@/components/ui/PageHeader';
import useAuth from '../../modules/Auth/useAuth';
import EntityMeta from '../../modules/common/components/EntityMeta';
import ImageGallery from '../../modules/common/components/ImageGallery';
import SelectOptions from '../../modules/common/components/SelectOptions';
import SequenceField from '../../modules/common/components/SequenceField';
import ProductDetail from '../../modules/product/components/ProductDetail';
import useDeleteProduct from '../../modules/product/hooks/useDeleteProduct';
import useProduct from '../../modules/product/hooks/useProduct';
import useProductStatusOptions from '../../modules/product/hooks/useProductStatusOptions';
import useUpdateProduct from '../../modules/product/hooks/useUpdateProduct';

const ProductDetailPage = ({ slug }) => {
  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const router = useRouter();
  const { updateProduct } = useUpdateProduct();
  const deleteProduct = useDeleteProduct();
  const { product, loading, error, extendedData } = useProduct({ slug });

  const status = product?.status || 'DRAFT';
  const statusOptions = useProductStatusOptions({
    productId: product?._id,
    status,
  });
  const canManage = hasRole(IRoleAction.ManageProducts);

  if (error) {
    console.error('Error loading product:', error);
    return (
      <div className="mt-5 max-w-full">
        <p className="py-8 text-center text-danger" role="alert">
          {formatMessage({
            id: 'product_load_error',
            defaultMessage: 'Failed to load product',
          })}
        </p>
      </div>
    );
  }

  if (!product && !loading) {
    router.push('/404');
    return null;
  }

  if (loading && !product) return <Loading variant="detail" />;

  const title =
    product.texts?.title ||
    formatMessage({
      id: 'product_untitled',
      defaultMessage: 'Untitled product',
    });

  return (
    <div className="mt-5 max-w-full">
      <BreadCrumbs
        routeName={slug}
        depth={3}
        currentPageTitle={product.texts?.title}
      />
      {status === 'DELETED' && (
        <div className="mb-4 rounded-md border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
          {formatMessage({
            id: 'product_deleted_notice',
            defaultMessage:
              'This product has been deleted and is no longer active. Some actions may be restricted.',
          })}
        </div>
      )}
      <div className="flex min-w-full flex-wrap items-center justify-between gap-5">
        <PageHeader
          headerText={
            <>
              {title}
              {status === 'DELETED' && (
                <span className="ml-3 rounded bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-800 dark:bg-rose-900/40 dark:text-rose-300">
                  {formatMessage({
                    id: 'deleted_status',
                    defaultMessage: 'Deleted',
                  })}
                </span>
              )}
            </>
          }
          title={`${title} (${product._id})`}
        />
        <div className="flex flex-wrap gap-3">
          {status !== 'DELETED' && (
            <SelectOptions
              options={statusOptions}
              type={formatMessage({
                id: 'product',
                defaultMessage: 'Product',
              })}
            />
          )}
          <SequenceField
            id="sequence-input"
            sequence={product.sequence}
            disabled={!canManage}
            onChange={(sequence) =>
              updateProduct({ productId: product._id, product: { sequence } })
            }
          />
          {status === 'DRAFT' && canManage && (
            <Button
              variant="danger"
              icon={<XMarkIcon className="h-5 w-5" />}
              text={formatMessage({ id: 'delete', defaultMessage: 'Delete' })}
              onClick={() => deleteProduct(product)}
            />
          )}
        </div>
      </div>

      <EntityMeta
        id={product._id}
        type={product['__typename']}
        created={product.created}
        updated={product.updated}
        published={product.published}
      />

      <ImageGallery
        media={product.media}
        onSelect={() =>
          router.push(
            {
              pathname: router.pathname,
              query: { ...router.query, tab: 'media' },
            },
            undefined,
            { shallow: true },
          )
        }
      />

      <ProductDetail
        product={
          product as unknown as IProductDetailFragment & { __typename: string }
        }
        extendedData={extendedData}
      />
    </div>
  );
};

export default ProductDetailPage;
