import { useRouter } from 'next/router';
import { IRoleAction } from '../../gql/types';

import { useIntl } from 'react-intl';
import FormWrapper from '../../modules/common/components/FormWrapper';
import BreadCrumbs from '@/components/ui/BreadCrumbs';
import PageHeader from '@/components/ui/PageHeader';

import CountryForm from '../../modules/country/components/CountryForm';
import useCountry from '../../modules/country/hooks/useCountry';
import useRemoveCountry from '../../modules/country/hooks/useRemoveCountry';
import useUpdateCountry from '../../modules/country/hooks/useUpdateCountry';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import Button from '@/components/ui/Button';
import { XMarkIcon } from '@heroicons/react/24/outline';
import Loading from '@/components/ui/Loading';
import { normalizeCountryISOCode } from '../../modules/common/utils/utils';
import useAuth from '../../modules/Auth/useAuth';

const normalizeCountry = (country) => {
  return {
    isActive: country?.isActive,
    isoCode: country?.isoCode,
    defaultCurrencyCode: country?.defaultCurrency?.isoCode,
  };
};

const CountryDetailPage = ({ countryId }) => {
  const { push } = useRouter();

  const { formatMessage, locale } = useIntl();
  const confirmAction = useConfirmAction();
  const { hasRole } = useAuth();

  const { country, loading } = useCountry({ countryId: countryId as string });
  const { updateCountry } = useUpdateCountry();
  const { removeCountry } = useRemoveCountry();

  const onSubmit = async ({ isActive, isoCode, defaultCurrencyCode }) => {
    await updateCountry({
      country: { isActive, isoCode, defaultCurrencyCode },
      countryId: countryId as string,
    });

    return true;
  };

  const onDelete = async () => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_country_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this country? ',
      }),
      okText: formatMessage({
        id: 'delete_country',
        defaultMessage: 'Delete country',
      }),
      onConfirm: () => removeCountry({ countryId: countryId as string }),
      successMessage: formatMessage({
        id: 'country_deleted',
        defaultMessage: 'Country deleted successfully',
      }),
      onSuccess: () => push('/country'),
    });
  };

  return (
    <>
      <BreadCrumbs
        currentPageTitle={normalizeCountryISOCode(locale, country?.isoCode)}
      />
      <div className="items-center flex min-w-full justify-between gap-3 flex-wrap">
        <PageHeader
          headerText={normalizeCountryISOCode(locale, country?.isoCode)}
        />
        {hasRole(IRoleAction.ManageCountries) && (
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
            <CountryForm
              isEdit
              defaultValue={normalizeCountry(country)}
              onSubmit={onSubmit}
            />
          </FormWrapper>
        </div>
      )}
    </>
  );
};

export default CountryDetailPage;
