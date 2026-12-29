import { useIntl } from 'react-intl';
import Accordion from '@/components/ui/Accordion/Accordion';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useRemoveProductVariation from '../hooks/useRemoveProductVariation';

import Variation from './Variation';
import ProductVariationOptionsList from './ProductVariationOptionsList';

const ProductVariationsList = ({ productVariationId, variation }) => {
  const { formatMessage } = useIntl();
  const confirmAction = useConfirmAction();
  const { options } = variation;
  const { removeProductVariation } = useRemoveProductVariation();

  const onDeleteVariation = async () => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_product_variation_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this variation? ',
      }),
      okText: formatMessage({
        id: 'delete_product_variation',
        defaultMessage: 'Delete variation',
      }),
      onConfirm: () => removeProductVariation({ productVariationId }),
      successMessage: formatMessage({
        id: 'product_variation_deleted',
        defaultMessage: 'Variation deleted successfully',
      }),
    });
  };

  const variations = [
    {
      header: (
        <Variation
          onDelete={onDeleteVariation}
          variation={variation}
          type={variation.type}
        />
      ),
      body: (
        <ProductVariationOptionsList
          key={productVariationId}
          variationId={variation._id}
          options={options}
        />
      ),
    },
  ];

  return (
    <Accordion
      data-variationid={variation._id}
      data={variations}
      containerCSS="w-full max-w-full !my-0 !border-0 !shadow-none relative"
      bodyCSS="bg-surface-subtle !border-t-0 relative overflow-visible"
      itemContainerCSS="!mt-0 !mb-0 !border-0"
      headerCSS="w-full flex items-center justify-between !p-0 !bg-transparent !border-0"
      hideChevron={true}
    />
  );
};

export default ProductVariationsList;
