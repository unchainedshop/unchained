import { useRouter } from 'next/router';

import { IRoleAction } from '../../gql/types';

import { useIntl } from 'react-intl';
import { IDeliveryProviderType } from '../../gql/types';
import useAuth from '../../modules/Auth/useAuth';

import BreadCrumbs from '@/components/ui/BreadCrumbs';
import ListHeader from '@/components/ui/ListHeader';
import Loading from '@/components/ui/Loading';
import PageHeader from '@/components/ui/PageHeader';
import ProvidersFilter from '../../modules/common/components/ProvidersFilter';
import ProvidersList from '../../modules/common/components/ProvidersList';
import useDeliveryProviders from '../../modules/delivery-provider/hooks/useDeliveryProviders';
import useDeliveryProviderTypes from '../../modules/delivery-provider/hooks/useDeliveryProviderTypes';
import useRemoveDeliveryProvider from '../../modules/delivery-provider/hooks/useRemoveDeliveryProvider';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import DeliveryProviderDetailPage from './DeliveryProviderDetailPage';

const DeliveryProviders = () => {
  const router = useRouter();
  const { query } = router;
  const { type, deliveryProviderId } = query;

  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const { deliveryProviders, deliveryProvidersCount, loading } =
    useDeliveryProviders({
      type: type as IDeliveryProviderType,
    });
  const confirmAction = useConfirmAction();
  const { removeDeliveryProvider } = useRemoveDeliveryProvider();
  const { deliveryProviderType } = useDeliveryProviderTypes();
  const onRemoveDeliveryProvider = async (deliveryProviderId) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_delivery_provider_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this delivery provider?',
      }),
      okText: formatMessage({
        id: 'delete_delivery_provider',
        defaultMessage: 'Delete delivery provider',
      }),
      onConfirm: () => removeDeliveryProvider({ deliveryProviderId }),
      successMessage: formatMessage({
        id: 'delivery_provider_deleted',
        defaultMessage: 'Delivery provider deleted successfully',
      }),
    });
  };

  if (deliveryProviderId)
    return (
      <DeliveryProviderDetailPage deliveryProviderId={deliveryProviderId} />
    );
  return (
    <>
      <BreadCrumbs />
      <PageHeader
        headerText={formatMessage(
          (deliveryProvidersCount ?? 0) === 1
            ? {
                id: 'delivery_provider_count_header_singular',
                defaultMessage: '1 Delivery Provider',
              }
            : {
                id: 'delivery_providers_count_header',
                defaultMessage: '{count} Delivery Providers',
              },
          { count: deliveryProvidersCount ?? 0 },
        )}
        addPath={
          hasRole(IRoleAction.ManageDeliveryProviders) &&
          '/delivery-provider/new'
        }
        addButtonText={formatMessage({
          id: 'add_delivery_provider',
          defaultMessage: 'Add Delivery Provider',
        })}
      />
      <ListHeader>
        <ProvidersFilter
          providerType={deliveryProviderType?.map(({ value }) => value)}
        />
      </ListHeader>
      {loading ? (
        <Loading variant="list" />
      ) : (
        <ProvidersList
          canEdit={hasRole(IRoleAction.ViewDeliveryProvider)}
          canDelete={hasRole(IRoleAction.ManageDeliveryProviders)}
          providerPath="/delivery-provider?deliveryProviderId"
          providers={deliveryProviders}
          onRemove={onRemoveDeliveryProvider}
        />
      )}
    </>
  );
};

export default DeliveryProviders;
