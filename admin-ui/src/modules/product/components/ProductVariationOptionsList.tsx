import { useIntl } from 'react-intl';
import NoData from '@/components/ui/NoData';
import { OnSubmitType } from '../../forms/hooks/useForm';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useCreateProductVariationOption from '../hooks/useCreateProductVariationOption';
import useRemoveProductVariationOption from '../hooks/useRemoveProductVariationOption';

import ProductVariationOptionForm from './ProductVariationOptionForm';
import ProductVariationOptionItem from './ProductVariationOptionItem';
import useApp from '../../common/hooks/useApp';

const ProductVariationOptionsList = ({ variationId, options }) => {
  const { createProductVariationOption } = useCreateProductVariationOption();
  const { formatMessage } = useIntl();
  const { selectedLocale } = useApp();
  const confirmAction = useConfirmAction();
  const { removeProductVariationOption } = useRemoveProductVariationOption();

  const onDeleteOption = async (productVariationOptionValue) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_variation_option_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this option? ',
      }),
      okText: formatMessage({
        id: 'delete_variation_option',
        defaultMessage: 'Delete option',
      }),
      onConfirm: () =>
        removeProductVariationOption({
          productVariationId: variationId,
          productVariationOptionValue,
        }),
      successMessage: formatMessage({
        id: 'product_variation_option_deleted',
        defaultMessage: 'Variation option deleted successfully',
      }),
    });
  };

  const onSubmit: OnSubmitType = async ({ value, title }) => {
    await createProductVariationOption({
      productVariationId: variationId,
      option: value,
      texts: [{ title, locale: selectedLocale }],
    });
    return { success: true };
  };

  return (
    <div className="relative overflow-visible">
      <ProductVariationOptionForm onSubmit={onSubmit} />
      {options.length ? (
        options.map((option) => (
          <ProductVariationOptionItem
            variationId={variationId}
            key={option._id}
            option={option}
            onDelete={onDeleteOption}
          />
        ))
      ) : (
        <NoData
          message={formatMessage({ id: 'option', defaultMessage: 'Option' })}
        />
      )}
    </div>
  );
};

export default ProductVariationOptionsList;
