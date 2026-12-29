import { useCallback, useMemo, useState } from 'react';
import { IRoleAction } from '../../../gql/types';

import { useIntl } from 'react-intl';
import { ISortDirection } from '../../../gql/types';
import Button from '@/components/ui/Button';
import { TrashIcon } from '@heroicons/react/20/solid';
import Combobox from '@/components/ui/form/Combobox';
import deBounce from '../../common/utils/deBounce';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useModal from '../../modal/hooks/useModal';
import useAddProductAssignment from '../hooks/useAddProductAssignment';
import useProducts from '../hooks/useProducts';
import useRemoveProductAssignment from '../hooks/useRemoveProductAssignment';
import {
  getRowVector,
  normalizeProduct,
} from '../utils/productAssignment.utils';
import Table from '../../common/components/Table';
import Link from 'next/link';
import generateUniqueId from '../../common/utils/getUniqueId';
import { SparklesIcon } from '@heroicons/react/24/outline';
import ProductAssignmentScaffoldForm from './ProductAssignmentScaffoldForm';
import useAuth from '../../Auth/useAuth';

const ProductAssignmentRow = ({
  columns,
  columnsText,
  variationProduct,
  product,
  loading,
  disabled,
  proxyId,
  columnKeys,
}) => {
  const { formatMessage } = useIntl();

  const [queryString, setQueryString] = useState('');
  const { addProductAssignment } = useAddProductAssignment();
  const { removeProductAssignment } = useRemoveProductAssignment();
  const { hasRole } = useAuth();
  const { setModal } = useModal();
  const confirmAction = useConfirmAction();
  const { products } = useProducts({
    queryString,
    limit: 50,
    sort: [{ key: 'created', value: ISortDirection.Desc }],
  });
  const vectors = useMemo(
    () =>
      columns
        .map((optionValue, index) =>
          getRowVector(optionValue, index, columnKeys),
        )
        .filter(({ value }) => value),
    [columns, columnKeys],
  );

  const handleProductAssignment = useCallback(
    async (productId: string | string[] | null) => {
      if (productId && typeof productId === 'string') {
        await addProductAssignment({ proxyId, productId, vectors });
      }
    },
    [vectors, addProductAssignment, proxyId],
  );

  const handleRemoveAssignment = useCallback(async () => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_product_assignment',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this assignment? ',
      }),
      okText: formatMessage({
        id: 'delete_variation_assignment',
        defaultMessage: 'Delete assignment',
      }),
      onConfirm: () => removeProductAssignment({ proxyId, vectors }),
    });
  }, [proxyId, vectors, formatMessage, setModal, removeProductAssignment]);

  const debouncedQuery = useMemo(() => deBounce(200)(setQueryString), []);
  const showMismatchWarning =
    !variationProduct && product?.variations?.length !== columns?.length;

  const selectOptions = useMemo(() => {
    return (
      products
        ?.map(normalizeProduct)
        .filter(({ value }) => value !== proxyId) || []
    );
  }, [products, proxyId]);

  const scaffoldVariationProduct = async () => {
    await setModal(
      <ProductAssignmentScaffoldForm
        proxyProduct={product}
        vectors={vectors}
        optionTitles={columnsText}
        onSuccess={() => {
          setModal(null);
        }}
      />,
    );
  };

  return (
    <Table.Row>
      {columnsText.map((columnText, index) => (
        <Table.Cell key={columns[index]} className="font-medium">
          {columnText}
        </Table.Cell>
      ))}

      <Table.Cell>
        {variationProduct ? (
          <div className="flex items-center">
            <Link href={`/products?slug=${generateUniqueId(variationProduct)}`}>
              <span className="text-green-700 dark:text-green-300 font-medium">
                {variationProduct?.texts?.title}
              </span>
            </Link>
          </div>
        ) : showMismatchWarning ? (
          <div className="mt-1 text-sm text-rose-600 italic">
            {formatMessage({
              id: 'assign_product_needs_variations',
              defaultMessage:
                'Please configure all variation options before assigning a product.',
            })}
          </div>
        ) : (
          <div className="relative w-full">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <Combobox
                  name="productId"
                  placeholder={formatMessage({
                    id: 'search_product',
                    defaultMessage: 'Search product',
                  })}
                  isLoading={loading}
                  disabled={disabled}
                  onChange={handleProductAssignment}
                  onSearch={debouncedQuery}
                  options={selectOptions}
                  className="mt-1 w-full"
                />
              </div>
              {hasRole(IRoleAction.ManageProducts) && (
                <Button onClick={scaffoldVariationProduct}>
                  <SparklesIcon className="h-5 w-5" />
                </Button>
              )}
            </div>
          </div>
        )}
      </Table.Cell>
      <Table.Cell>
        {variationProduct && variationProduct._id && (
          <Button
            variant="danger"
            size="xs"
            rounded="full"
            icon={<TrashIcon className="h-5 w-5" />}
            ariaLabel={formatMessage({
              id: 'delete',
              defaultMessage: 'Delete',
            })}
            onClick={handleRemoveAssignment}
          />
        )}
      </Table.Cell>
    </Table.Row>
  );
};

export default ProductAssignmentRow;
