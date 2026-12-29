import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { IRoleAction } from '../../gql/types';
import BreadCrumbs from '@/components/ui/BreadCrumbs';
import Button from '@/components/ui/Button';
import Loading from '@/components/ui/Loading';
import PageHeader from '@/components/ui/PageHeader';
import useAuth from '../../modules/Auth/useAuth';
import AssortmentDetail from '../../modules/assortment/components/AssortmentDetail';
import useAssortment from '../../modules/assortment/hooks/useAssortment';
import useAssortmentStatusOptions from '../../modules/assortment/hooks/useAssortmentStatusOptions';
import useRemoveAssortment from '../../modules/assortment/hooks/useRemoveAssortment';
import useUpdateAssortment from '../../modules/assortment/hooks/useUpdateAssortment';
import EntityMeta from '../../modules/common/components/EntityMeta';
import ImageGallery from '../../modules/common/components/ImageGallery';
import SelectOptions from '../../modules/common/components/SelectOptions';
import SequenceField from '../../modules/common/components/SequenceField';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';

const AssortmentDetailPage = ({ assortmentSlug }) => {
  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const router = useRouter();
  const confirmAction = useConfirmAction();
  const { updateAssortment } = useUpdateAssortment();
  const { removeAssortment } = useRemoveAssortment();
  const { assortment, loading, extendedData } = useAssortment({
    slug: assortmentSlug,
  });
  const { activeOptions, rootOptions } = useAssortmentStatusOptions({
    assortmentId: assortment?._id,
    isActive: assortment?.isActive,
    isRoot: assortment?.isRoot,
  });
  const canManage = hasRole(IRoleAction.ManageAssortments);

  if (!assortment && !loading) {
    router.push('/404');
    return null;
  }

  if (loading && !assortment) return <Loading variant="detail" />;

  const handleDeleteAssortment = () =>
    confirmAction({
      message: formatMessage({
        id: 'delete_assortment_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it and it is nonreversible. Are you sure you want to delete this assortment?',
      }),
      onConfirm: () => removeAssortment({ assortmentId: assortment._id }),
      successMessage: formatMessage({
        id: 'assortment_deleted_success',
        defaultMessage: 'Deleted successfully',
      }),
      onSuccess: () => router.push('/assortments'),
    });

  const title =
    assortment.texts?.title ||
    formatMessage({
      id: 'untitled_assortment',
      defaultMessage: 'Untitled Assortment',
    });
  const typeLabel = formatMessage({
    id: 'assortment',
    defaultMessage: 'Assortment',
  });

  return (
    <div className="mt-5 max-w-full">
      <BreadCrumbs
        routeName={assortmentSlug}
        depth={3}
        currentPageTitle={assortment.texts?.title}
      />
      <div className="flex min-w-full flex-wrap items-center justify-between gap-5">
        <PageHeader headerText={title} title={`${title} (${assortment._id})`} />
        <div className="flex flex-wrap gap-3">
          <SelectOptions options={activeOptions} type={typeLabel} />
          <SelectOptions options={rootOptions} type={typeLabel} />
          <SequenceField
            id="sequence"
            sequence={assortment.sequence}
            disabled={!canManage}
            onChange={(sequence) =>
              updateAssortment({
                assortmentId: assortment._id,
                assortment: { sequence },
              })
            }
          />
          {canManage && (
            <Button
              variant="danger"
              icon={<XMarkIcon className="h-5 w-5" />}
              text={formatMessage({ id: 'delete', defaultMessage: 'Delete' })}
              onClick={handleDeleteAssortment}
            />
          )}
        </div>
      </div>

      <EntityMeta
        id={assortment._id}
        created={assortment.created}
        updated={assortment.updated}
      />

      <ImageGallery
        media={assortment.media}
        onSelect={() =>
          router.push(
            {
              pathname: router.pathname,
              query: { ...router.query, tab: 'media' },
            },
            undefined,
            { shallow: true },
          )
        }
      />

      <AssortmentDetail assortment={assortment} extendedData={extendedData} />
    </div>
  );
};

export default AssortmentDetailPage;
