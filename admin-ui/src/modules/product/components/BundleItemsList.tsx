import { useIntl } from 'react-intl';
import Loading from '@/components/ui/Loading';
import NoData from '@/components/ui/NoData';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useProductBundleItems from '../hooks/useProductBundleItems';
import useRemoveBundleItem from '../hooks/useRemoveBundleItem';
import BundleProductsListItem from './BundleProductsListItem';
import useApp from '../../common/hooks/useApp';

const BundleItemsList = ({ productId }) => {
  const { formatMessage } = useIntl();
  const confirmAction = useConfirmAction();
  const { selectedLocale } = useApp();
  const { bundleItems, loading } = useProductBundleItems({
    productId,
    forceLocale: selectedLocale,
  });
  const { removeBundleItem } = useRemoveBundleItem();

  const onRemoveBundleItem = async (index) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_bundle_item_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this bundle item? ',
      }),
      okText: formatMessage({
        id: 'delete_bundle_item',
        defaultMessage: 'Delete item',
      }),
      onConfirm: () => removeBundleItem({ productId, index }),
      successMessage: formatMessage({
        id: 'bundle_item_deleted',
        defaultMessage: 'Bundle item deleted successfully',
      }),
    });
  };

  if (loading) return <Loading variant="list" />;

  return bundleItems.length ? (
    <>
      {bundleItems.map((bundleItem, index) => (
        <BundleProductsListItem
          key={bundleItem.product._id}
          index={index}
          item={bundleItem}
          onDelete={onRemoveBundleItem}
        />
      ))}
    </>
  ) : (
    <NoData
      message={formatMessage({
        id: 'bundle',
        defaultMessage: 'Bundle product',
      })}
    />
  );
};

export default BundleItemsList;
