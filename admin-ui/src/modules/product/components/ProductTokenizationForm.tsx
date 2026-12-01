import { useEffect } from 'react';
import { IRoleAction } from '../../../gql/types';

import { FormattedMessage, useIntl } from 'react-intl';
import useAuth from '../../Auth/useAuth';
import FormWrapper from '../../common/components/FormWrapper';
import SelfDocumentingView from '../../common/components/SelfDocumentingView';
import convertArrayOfObjectToObject from '../../common/convertArrayOfObjectToObject';
import Form from '../../forms/components/Form';
import CheckboxField from '@/components/ui/form/CheckboxField';
import FormErrors from '@/components/ui/form/FormErrors';
import JSONAreaField from '@/components/ui/form/JSONAreaField';
import SelectField from '@/components/ui/form/SelectField';
import SubmitButton from '@/components/ui/form/SubmitButton';
import TextField from '@/components/ui/form/TextField';
import useForm, { OnSubmitType } from '../../forms/hooks/useForm';
import useProductTokenization from '../hooks/useProductTokenization';
import useSmartContractStandards from '../hooks/useSmartContractStandards';
import useUpdateProductTokenization from '../hooks/useUpdateProductTokenization';

const ProductTokenizationForm = ({ productId, disabled = false }) => {
  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const { smartContractStandards } = useSmartContractStandards();
  const { updateProductTokenization } = useUpdateProductTokenization();
  const { product, loading } = useProductTokenization({ productId });

  const onSubmit: OnSubmitType = async ({
    contractAddress,
    contractStandard,
    tokenId,
    supply,
    unlimitedSupply,
    ercMetadataProperties,
  }) => {
    const { error } = await updateProductTokenization({
      productId,
      tokenization: {
        contractAddress: contractAddress || undefined,
        contractStandard,
        tokenId: tokenId || undefined,
        supply: unlimitedSupply ? -1 : supply,
        ercMetadataProperties: ercMetadataProperties
          ? JSON.parse(ercMetadataProperties)
          : undefined,
      },
    });
    return { success: !error, error };
  };

  const successMessage = formatMessage({
    id: 'token_updated',
    defaultMessage: 'Token updated successfully!',
  });

  const form = useForm({
    disabled,
    submit: onSubmit,
    successMessage,
    initialValues: {
      contractAddress: '',
      contractStandard: '',
      tokenId: '',
      supply: '',
      unlimitedSupply: false,
      ercMetadataProperties: null,
    },
  });

  useEffect(() => {
    if (!loading) {
      const ercMetadataProperties =
        product?.contractConfiguration?.ercMetadataProperties;
      const supply = product?.contractConfiguration?.supply;
      form.api.setValues({
        contractAddress: product?.contractAddress || '',
        contractStandard: product?.contractStandard || '',
        tokenId: product?.contractConfiguration?.tokenId || '',
        supply: supply >= 0 ? supply : '',
        unlimitedSupply: !(supply >= 0),
        ercMetadataProperties: ercMetadataProperties
          ? JSON.stringify(ercMetadataProperties, null, 2)
          : null,
      });
    }
  }, [loading]);

  return (
    <SelfDocumentingView
      documentationLabel={formatMessage({
        id: 'token',
        defaultMessage: 'Token',
      })}
      className="mt-2 lg:mt-5"
      documentation={
        <FormattedMessage
          id="tokenized_product_text_form_description"
          defaultMessage="<b>Contract standards </b> <ol> 
          <dt><b> ERC721 </b></dt> <dd> Buying multiple Products leads to multiple Tokens (leave the Token Serial Number at 0 so new ones are generated)  </dd>
            <dt> <b> ERC1155 </b></dt> <dd> Buying 3 products leads to one token with balance 3 under the given Token Serial Number </dd>
            <dt> <b> Contract address </b></dt> <dd> Address of a token on a given network </dd> </ol>"
          values={{
            ol: (chunk) => <ol>{chunk} </ol>,
            dt: (chunk) => <dt className="bold">{chunk} </dt>,
            dd: (chunk) => <dd>{chunk} </dd>,
            b: (chunk) => <b>{chunk} </b>,
          }}
        />
      }
    >
      <FormWrapper>
        <Form form={form}>
          <div className="p-5 pb-7 sm:max-w-full flex flex-col gap-y-5">
            <SelectField
              className="w-full"
              label={formatMessage({
                id: 'contract-standard',
                defaultMessage: 'Contract standard',
              })}
              placeholder={formatMessage({
                id: 'contract-standard',
                defaultMessage: 'Contract standard',
              })}
              required
              name="contractStandard"
              options={convertArrayOfObjectToObject(
                smartContractStandards,
                'label',
                'value',
              )}
            />
            <TextField
              name="contractAddress"
              id="contractAddress"
              label={formatMessage({
                id: 'contract-address-label',
                defaultMessage: 'Contract Address',
              })}
              placeholder={formatMessage({
                id: 'contract-address-label',
                defaultMessage: 'Contract Address',
              })}
              className="block w-full max-w-full rounded-md border-border-default text-sm  focus:ring-focus-ring sm:text-sm"
            />
            <TextField
              name="supply"
              id="supply"
              type="number"
              label={formatMessage({
                id: 'token-supply',
                defaultMessage: 'Supply',
              })}
              placeholder={formatMessage({
                id: 'token-supply',
                defaultMessage: 'Supply',
              })}
              required={!form.api.values.unlimitedSupply}
              disabled={disabled || form.api.values.unlimitedSupply}
              className="block w-full max-w-full rounded-md border-border-default text-sm  focus:ring-focus-ring sm:text-sm"
            />
            <CheckboxField
              name="unlimitedSupply"
              label={formatMessage({
                id: 'token-supply-unlimited',
                defaultMessage: 'Unlimited',
              })}
              disabled={disabled}
              containerClassName="flex items-center gap-2"
            />
            <TextField
              name="tokenId"
              id="tokenId"
              label={formatMessage({
                id: 'token-id-label',
                defaultMessage: 'Token Serial Number',
              })}
              placeholder={formatMessage({
                id: 'token-id-label',
                defaultMessage: 'Token Serial Number',
              })}
              className="block w-full max-w-full rounded-md border-border-default text-sm  focus:ring-focus-ring sm:text-sm"
            />
            <JSONAreaField
              name="ercMetadataProperties"
              required={false}
              rows={6}
              label={formatMessage({
                id: 'erc_metadata_properties',
                defaultMessage: 'ERC metadata properties',
              })}
            />
            <FormErrors />
          </div>

          {hasRole(IRoleAction.ManageProducts) && (
            <div className="space-y-6 border-t border-t-border-subtle bg-surface-subtle p-5 text-right">
              <SubmitButton
                label={formatMessage({
                  id: 'update_token',
                  defaultMessage: 'Update token',
                })}
              />
            </div>
          )}
        </Form>
      </FormWrapper>
    </SelfDocumentingView>
  );
};

export default ProductTokenizationForm;
