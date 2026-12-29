import { useRouter } from 'next/router';
import { IRoleAction } from '../../gql/types';

import { useIntl } from 'react-intl';

import BreadCrumbs from '@/components/ui/BreadCrumbs';
import PageHeader from '@/components/ui/PageHeader';
import useRemoveWarehousingProvider from '../../modules/warehousing-providers/hooks/useRemoveWarehousingProvider';
import useUpdateWarehousingProvider from '../../modules/warehousing-providers/hooks/useUpdateWarehousingProvider';
import useWarehousingProvider from '../../modules/warehousing-providers/hooks/useWarehousingProvider';
import ProviderDetail from '../../modules/common/components/ProviderDetail';
import Loading from '@/components/ui/Loading';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import Button from '@/components/ui/Button';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { getInterfaceLabel } from '../../modules/common/utils/utils';
import useAuth from '../../modules/Auth/useAuth';

const WarehousingProviderDetailPage = ({ warehousingProviderId }) => {
  const { formatMessage } = useIntl();
  const confirmAction = useConfirmAction();
  const { push: routerPush } = useRouter();
  const { hasRole } = useAuth();

  const { updateWarehousingProvider } = useUpdateWarehousingProvider();
  const { removeWarehousingProvider } = useRemoveWarehousingProvider();

  const { warehousingProvider, loading } = useWarehousingProvider({
    warehousingProviderId: warehousingProviderId as string,
  });
  const onSubmit = async ({ configuration: config }) => {
    await updateWarehousingProvider({
      warehousingProvider: {
        configuration: JSON.parse(config || '[]'),
      },
      warehousingProviderId: warehousingProviderId as string,
    });
    return true;
  };

  const onSubmitSuccess = () => {
    routerPush('/warehousing-provider');
  };

  const handleOnClick = async () => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_warehousing_provider_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this warehousing provider? ',
      }),
      okText: formatMessage({
        id: 'delete_warehousing_provider',
        defaultMessage: 'Delete warehousing Provider',
      }),
      onConfirm: () =>
        removeWarehousingProvider({
          warehousingProviderId: warehousingProviderId as string,
        }),
      successMessage: formatMessage({
        id: 'warehousing_provider_deleted',
        defaultMessage: 'Warehousing provider deleted successfully',
      }),
      onSuccess: () => routerPush('/warehousing-provider'),
    });
  };

  return (
    <>
      <BreadCrumbs
        currentPageTitle={getInterfaceLabel(warehousingProvider?.interface)}
      />
      <div className="items-center flex min-w-full justify-between gap-3 flex-wrap">
        <PageHeader
          headerText={formatMessage({
            id: 'update_warehousing_provider_header',
            defaultMessage: 'Update warehousing provider',
          })}
          title={formatMessage(
            {
              id: 'warehouse_detail_title',
              defaultMessage: 'Warehouse {name}',
            },
            { name: getInterfaceLabel(warehousingProvider?.interface) },
          )}
        />
        {hasRole(IRoleAction.ManageWarehousingProviders) && (
          <Button
            variant="danger"
            icon={<XMarkIcon className="h-5 w-5" />}
            text={formatMessage({ id: 'delete', defaultMessage: 'Delete' })}
            onClick={handleOnClick}
          />
        )}
      </div>

      {loading ? (
        <Loading variant="detail" />
      ) : (
        <ProviderDetail
          readOnly={!hasRole(IRoleAction.ManageWarehousingProviders)}
          provider={warehousingProvider}
          onSubmit={onSubmit}
          onSubmitSuccess={onSubmitSuccess}
        />
      )}
    </>
  );
};

export default WarehousingProviderDetailPage;
