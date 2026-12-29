import { useIntl } from 'react-intl';
import { IRoleAction } from '../../../gql/types';
import useForm, { OnSubmitType } from '../../forms/hooks/useForm';
import Form from '../../forms/components/Form';
import TextField from '@/components/ui/form/TextField';
import SubmitButton from '@/components/ui/form/SubmitButton';
import useAuth from '../../Auth/useAuth';
import useScaffoldVariationProduct from '../hooks/useScaffoldVariationProduct';
import SelectField from '@/components/ui/form/SelectField';
import { IProductType } from '../../../gql/types';
import useApp from '../../common/hooks/useApp';
import ModalTitle from '../../modal/components/ModalTitle';

const ProductAssignmentScaffoldForm = ({
  proxyProduct,
  vectors,
  optionTitles,
  onSuccess,
}) => {
  const { formatMessage } = useIntl();
  const { selectedLocale } = useApp();
  const scaffoldProduct = useScaffoldVariationProduct({
    onSuccess,
    proxyProduct,
    vectors,
    locale: selectedLocale,
  });
  const { hasRole } = useAuth();

  const defaultTitle = [proxyProduct?.texts?.title, ...optionTitles]
    .filter(Boolean)
    .join(' ');

  const onSubmit: OnSubmitType = async ({ title, type }) => {
    try {
      await scaffoldProduct({ title, type });
      return { success: true };
    } catch (e) {
      return { success: false, error: { message: e?.message } };
    }
  };
  const successMessage = formatMessage({
    id: 'product-scaffolded-success',
    defaultMessage: 'Product scaffolded successfully',
  });
  const form = useForm({
    submit: onSubmit,
    successMessage,
    enableReinitialize: true,
    initialValues: {
      title: defaultTitle,
      type: IProductType.SimpleProduct,
    },
  });

  return (
    <Form className="mt-3 rounded-md" form={form}>
      <div className="p-5 pb-7 sm:max-w-full flex flex-col gap-3">
        <ModalTitle>
          {formatMessage({
            id: 'scaffold_variation_title',
            defaultMessage: 'Scaffold variation product',
          })}
        </ModalTitle>
        <TextField
          name="title"
          id="title"
          label={formatMessage({
            id: 'name',
            defaultMessage: 'Name',
          })}
          required
          className="block w-full max-w-full rounded-md border-border-default text-sm focus:ring-focus-ring sm:text-sm"
        />
        <SelectField
          className="mt-1 w-full"
          label={formatMessage({ id: 'type', defaultMessage: 'Type' })}
          placeholder={formatMessage({ id: 'type', defaultMessage: 'Type' })}
          required
          name="type"
          options={Object.fromEntries(
            Object.entries(IProductType).map(([key, value]) => [value, key]),
          )}
        />
      </div>

      {hasRole(IRoleAction.ManageProducts) && (
        <div className="border-t border-t-border-subtle bg-surface-subtle p-5 text-right">
          <SubmitButton
            label={formatMessage({
              id: 'scaffold_product',
              defaultMessage: 'Scaffold',
            })}
          />
        </div>
      )}
    </Form>
  );
};

export default ProductAssignmentScaffoldForm;
