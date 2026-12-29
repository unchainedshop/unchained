import { useRouter } from 'next/router';
import { IRoleAction } from '../../gql/types';

import { useIntl } from 'react-intl';

import FormWrapper from '../../modules/common/components/FormWrapper';
import CurrencyForm from '../../modules/currency/components/CurrencyForm';
import useCurrency from '../../modules/currency/hooks/useCurrency';
import useRemoveCurrency from '../../modules/currency/hooks/useRemoveCurrency';
import useUpdateCurrency from '../../modules/currency/hooks/useUpdateCurrency';
import BreadCrumbs from '@/components/ui/BreadCrumbs';
import PageHeader from '@/components/ui/PageHeader';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import Button from '@/components/ui/Button';
import { XMarkIcon } from '@heroicons/react/24/outline';
import Loading from '@/components/ui/Loading';
import { normalizeCurrencyISOCode } from '../../modules/common/utils/utils';
import useAuth from '../../modules/Auth/useAuth';

const CurrencyDetailPage = ({ currencyId }) => {
  const { push } = useRouter();
  const { formatMessage, locale } = useIntl();
  const { hasRole } = useAuth();
  const confirmAction = useConfirmAction();

  const { currency, loading } = useCurrency({
    currencyId: currencyId as string,
  });
  const { updateCurrency } = useUpdateCurrency();
  const { removeCurrency } = useRemoveCurrency();
  const onSubmit = async ({ isActive, isoCode, contractAddress }) => {
    await updateCurrency({
      currencyId: currencyId as string,
      currency: { isActive, isoCode, contractAddress },
    });
    return true;
  };

  const onDelete = async () => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_currency_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this currency? ',
      }),
      okText: formatMessage({
        id: 'delete_currency',
        defaultMessage: 'Delete currency',
      }),
      onConfirm: () => removeCurrency({ currencyId: currencyId as string }),
      successMessage: formatMessage({
        id: 'currency_deleted',
        defaultMessage: 'Currency deleted successfully',
      }),
      onSuccess: () => push('/currency'),
    });
  };

  return (
    <>
      <BreadCrumbs
        currentPageTitle={normalizeCurrencyISOCode(locale, currency?.isoCode)}
      />
      <div className="items-center flex min-w-full justify-between gap-3 flex-wrap">
        <PageHeader
          headerText={normalizeCurrencyISOCode(locale, currency?.isoCode)}
        />
        {hasRole(IRoleAction.ManageCurrencies) && (
          <Button
            variant="danger"
            icon={<XMarkIcon className="h-5 w-5" />}
            text={formatMessage({ id: 'delete', defaultMessage: 'Delete' })}
            onClick={onDelete}
          />
        )}
      </div>
      {loading ? (
        <Loading variant="form" />
      ) : (
        <div className="mx-auto mt-6 sm:max-w-xl">
          <FormWrapper>
            <CurrencyForm onSubmit={onSubmit} defaultValue={currency} isEdit />
          </FormWrapper>
        </div>
      )}
    </>
  );
};

export default CurrencyDetailPage;
