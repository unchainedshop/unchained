import { useIntl } from 'react-intl';
import SaveAndCancelButtons from '@/components/ui/SaveAndCancelButtons';
import TextField from '@/components/ui/form/TextField';
import ProfileField from './ProfileField';

const AddressFields = ({
  isEdit,
  address,
  onCancel,
}: {
  isEdit: boolean;
  address?: Record<string, any>;
  onCancel: () => void;
}) => {
  const { formatMessage } = useIntl();

  const renderField = (name: string, label: string, className?: string) => (
    <ProfileField
      className={className}
      label={label}
      isEdit={isEdit}
      input={<TextField className="mt-0 w-full" name={name} label={label} />}
    >
      {address?.[name]}
    </ProfileField>
  );

  return (
    <div className="space-y-4 -mb-6">
      <ProfileField
        label={formatMessage({ id: 'full_name', defaultMessage: 'Full name' })}
        isEdit={isEdit}
        input={
          <div className="flex w-full gap-2">
            <TextField
              className="w-full"
              labelClassName="text-sm text-text-muted"
              name="firstName"
              label={formatMessage({
                id: 'first_name',
                defaultMessage: 'First name',
              })}
            />
            <TextField
              className="w-full"
              labelClassName="text-sm text-text-muted"
              name="lastName"
              label={formatMessage({
                id: 'last_Name',
                defaultMessage: 'Last name',
              })}
            />
          </div>
        }
      >
        {address?.firstName} {address?.lastName}
      </ProfileField>
      {renderField(
        'company',
        formatMessage({ id: 'company', defaultMessage: 'Company' }),
      )}
      {renderField(
        'addressLine',
        formatMessage({
          id: 'address_line_1',
          defaultMessage: 'Address line 1 (Street, House no)',
        }),
      )}
      {renderField(
        'addressLine2',
        formatMessage({
          id: 'address_line_2',
          defaultMessage: 'Address line 2',
        }),
      )}

      <div className="grid grid-cols-1 gap-x-2 sm:grid-cols-2">
        {renderField(
          'regionCode',
          formatMessage({ id: 'region', defaultMessage: 'Region' }),
        )}
        {renderField(
          'postalCode',
          formatMessage({
            id: 'postal_code',
            defaultMessage: 'Postal/ZIP code',
          }),
        )}
        {renderField(
          'city',
          formatMessage({ id: 'city', defaultMessage: 'City' }),
          'mt-4',
        )}
        {renderField(
          'countryCode',
          formatMessage({ id: 'country_code', defaultMessage: 'Country code' }),
          'mt-4',
        )}
      </div>

      <div className="border-t border-t-border-subtle mt-3 -mx-6 -mb-6 bg-surface flex shrink-0 items-center justify-end space-x-4 pr-5">
        {isEdit && <SaveAndCancelButtons onCancel={onCancel} />}
      </div>
    </div>
  );
};

export default AddressFields;
