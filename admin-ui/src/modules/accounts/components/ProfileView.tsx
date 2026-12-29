import { useState } from 'react';
import { useIntl } from 'react-intl';
import DatePickerField from '@/components/ui/form/DatePickerField';
import SelectField from '@/components/ui/form/SelectField';
import TextField from '@/components/ui/form/TextField';
import SaveAndCancelButtons from '@/components/ui/SaveAndCancelButtons';
import { IRoleAction } from '../../../gql/types';
import FormWrapper from '../../common/components/FormWrapper';
import useFormatDateTime from '../../common/utils/useFormatDateTime';
import Form from '../../forms/components/Form';
import { validateBirthdate } from '../../forms/lib/validators';
import useProfileForm from '../hooks/useProfileForm';
import AddressFields from './AddressFields';
import ProfileAvatar from './ProfileAvatar';
import ProfileField from './ProfileField';
import ProfileSection from './ProfileSection';

const FIELD_CLASS_NAME = 'py-4 sm:grid sm:py-2';

const ProfileView = ({ profile, avatar, _id, viewerAllowedActions }) => {
  const { formatMessage } = useIntl();
  const { formatDateTime } = useFormatDateTime();
  const [isEdit, setIsEdit] = useState(false);
  const form = useProfileForm({
    userId: _id,
    profile,
    onUpdated: () => setIsEdit(false),
  });

  const isAllowed = (action: IRoleAction) =>
    Boolean(viewerAllowedActions?.includes(action));
  const canViewPrivateInfos = isAllowed(IRoleAction.ViewUserPrivateInfos);
  const canEditProfile =
    isAllowed(IRoleAction.UpdateUser) && canViewPrivateInfos;
  const onToggleEdit = () => setIsEdit(!isEdit);

  const labels = {
    displayName: formatMessage({
      id: 'displayName',
      defaultMessage: 'Display Name',
    }),
    gender: formatMessage({ id: 'gender', defaultMessage: 'Gender' }),
    birthday: formatMessage({ id: 'birthday', defaultMessage: 'Birthday' }),
    phoneMobile: formatMessage({
      id: 'mobile_phone',
      defaultMessage: 'Mobile phone',
    }),
  };

  return (
    <FormWrapper className="shadow-none">
      <Form form={form}>
        <div className="overflow-hidden rounded-md bg-surface-subtle">
          <div className="lg:grid lg:grid-cols-3">
            <div className="mb-5 lg:col-span-1 lg:pr-5">
              <ProfileSection
                title={formatMessage({
                  id: 'profile',
                  defaultMessage: 'Profile',
                })}
                description={formatMessage({
                  id: 'profile_notice',
                  defaultMessage:
                    'Name, gender, birthday and phone number of the user.',
                })}
                canEdit={canEditProfile}
                isEdit={isEdit}
                onToggleEdit={onToggleEdit}
              />
            </div>

            <div className="col-span-2 ml-auto rounded-md px-6 shadow-sm dark:shadow-none lg:w-full bg-surface">
              <div className="py-4">
                <ProfileAvatar
                  userId={_id}
                  avatar={avatar}
                  canUpload={isAllowed(IRoleAction.UploadUserAvatar)}
                />
                <ProfileField
                  className={FIELD_CLASS_NAME}
                  label={labels.displayName}
                  isEdit={isEdit}
                  input={
                    <TextField
                      className="mt-0 w-full"
                      name="displayName"
                      label={labels.displayName}
                    />
                  }
                >
                  {profile?.displayName}
                </ProfileField>
                <ProfileField
                  className={FIELD_CLASS_NAME}
                  label={labels.gender}
                  isEdit={isEdit}
                  input={
                    <SelectField
                      className="mt-0 w-full"
                      name="gender"
                      label={labels.gender}
                      options={{
                        M: formatMessage({
                          id: 'male',
                          defaultMessage: 'Male',
                        }),
                        F: formatMessage({
                          id: 'female',
                          defaultMessage: 'Female',
                        }),
                      }}
                    />
                  }
                >
                  {profile?.gender || 'n/a'}
                </ProfileField>
                {canViewPrivateInfos && (
                  <>
                    <ProfileField
                      className={FIELD_CLASS_NAME}
                      label={labels.birthday}
                      isEdit={isEdit}
                      input={
                        <DatePickerField
                          className="mt-0 w-full"
                          name="birthday"
                          label={labels.birthday}
                          validators={[validateBirthdate]}
                        />
                      }
                    >
                      {formatDateTime(profile?.birthday, {
                        dateStyle: 'short',
                      })}
                    </ProfileField>
                    <ProfileField
                      className={FIELD_CLASS_NAME}
                      label={labels.phoneMobile}
                      isEdit={isEdit}
                      input={
                        <TextField
                          className="mt-0 w-full"
                          name="phoneMobile"
                          label={labels.phoneMobile}
                        />
                      }
                    >
                      {profile?.phoneMobile || 'n/a'}
                    </ProfileField>
                  </>
                )}
              </div>
              {isEdit && (
                <div className="-mx-6 bg-surface flex shrink-0 items-center justify-end space-x-4 pr-5">
                  <SaveAndCancelButtons onCancel={onToggleEdit} />
                </div>
              )}
            </div>
          </div>

          <div className="my-7 pt-6 lg:grid lg:grid-cols-3">
            <div className="col-span-1 space-y-1 py-3 lg:py-0">
              <ProfileSection
                title={formatMessage({
                  id: 'address',
                  defaultMessage: 'Address',
                })}
                description={formatMessage({
                  id: 'address_notice',
                  defaultMessage: 'Postal address of the user.',
                })}
                canEdit={canEditProfile}
                isEdit={isEdit}
                onToggleEdit={onToggleEdit}
              />
            </div>

            <div className="col-span-2 w-full px-6 py-6 rounded-md shadow-sm dark:shadow-none lg:ml-auto lg:w-full bg-surface">
              <AddressFields
                isEdit={isEdit}
                address={profile?.address}
                onCancel={onToggleEdit}
              />
            </div>
          </div>
        </div>
      </Form>
    </FormWrapper>
  );
};

export default ProfileView;
