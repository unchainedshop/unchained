import { useIntl } from 'react-intl';
import { useRouter } from 'next/router';

import useCurrentUser from '../../modules/accounts/hooks/useCurrentUser';
import BreadCrumbs from '@/components/ui/BreadCrumbs';
import PageHeader from '@/components/ui/PageHeader';

import UserSettings from '../../modules/accounts/components/UserSettings';
import useDeleteUser from '../../modules/accounts/hooks/useDeleteUser';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import { useApollo } from '../../modules/apollo/apolloClient';
import logOut from '../../modules/accounts/hooks/logOut';
import { IRoleAction } from '../../gql/types';
import getUserManagementErrorMessage from '../../modules/accounts/getUserManagementErrorMessage';

const Profile = () => {
  const { formatMessage } = useIntl();
  const router = useRouter();
  const { currentUser, extendedData } = useCurrentUser();
  const { deleteUser } = useDeleteUser();
  const confirmAction = useConfirmAction();
  const apollo = useApollo({});
  const canRemoveUser = currentUser?.viewerAllowedActions?.includes(
    IRoleAction.RemoveUser,
  );

  const onDeleteUser = async () => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_account_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it ',
      }),
      okText: formatMessage({
        id: 'delete_account',
        defaultMessage: 'Delete account',
      }),
      onConfirm: () => deleteUser(),
      successMessage: formatMessage({
        id: 'account_deleted',
        defaultMessage: 'Account deleted successfully',
      }),
      onSuccess: () => logOut(apollo, router),
      getErrorMessage: getUserManagementErrorMessage,
    });
  };

  return (
    <div className=" max-w-6xl">
      <BreadCrumbs />
      <PageHeader
        headerText={formatMessage({
          id: 'account',
          defaultMessage: 'Account',
        })}
        onDelete={canRemoveUser ? onDeleteUser : null}
      />
      <UserSettings user={currentUser} extendedData={extendedData} />
    </div>
  );
};

export default Profile;
