import { useEffect } from 'react';
import { useIntl } from 'react-intl';
import useForm, { OnSubmitType } from '../../forms/hooks/useForm';
import useUpdateUserProfile from './useUpdateUserProfile';

/** The form of a user's profile and postal address. */
const useProfileForm = ({
  userId,
  profile,
  onUpdated,
}: {
  userId: string;
  profile: any;
  onUpdated: () => void;
}) => {
  const { formatMessage } = useIntl();
  const { updateUserProfile } = useUpdateUserProfile();

  const submit: OnSubmitType = async ({
    displayName,
    phoneMobile,
    birthday,
    gender,
    firstName,
    lastName,
    company,
    addressLine,
    addressLine2,
    postalCode,
    regionCode,
    countryCode,
    city,
  }) => {
    const result = await updateUserProfile({
      profile: {
        displayName,
        phoneMobile,
        birthday,
        gender,
        address: {
          firstName,
          lastName,
          company,
          addressLine,
          addressLine2,
          postalCode,
          regionCode,
          countryCode,
          city,
        },
      },
      userId,
    });
    onUpdated();
    return { success: true, data: result };
  };

  const form = useForm({
    submit,
    successMessage: formatMessage({
      id: 'profile_updated',
      defaultMessage: 'Profile updated successfully!',
    }),
    initialValues: {
      birthday: null,
      displayName: null,
      gender: null,
      phoneMobile: null,
      firstName: null,
      lastName: null,
      city: null,
      company: null,
      addressLine: null,
      addressLine2: null,
      postalCode: null,
      countryCode: null,
      regionCode: null,
    },
  });

  useEffect(() => {
    if (!Object.keys(profile || {}).length) return;
    const { birthday, displayName, gender, phoneMobile, address } = profile;
    form.api.setValues({
      birthday: birthday ? new Date(birthday) : null,
      displayName,
      gender,
      phoneMobile,
      firstName: address?.firstName,
      lastName: address?.lastName,
      city: address?.city,
      company: address?.company,
      addressLine: address?.addressLine,
      addressLine2: address?.addressLine2,
      postalCode: address?.postalCode,
      countryCode: address?.countryCode,
      regionCode: address?.regionCode,
    });
  }, [profile]);

  return form;
};

export default useProfileForm;
