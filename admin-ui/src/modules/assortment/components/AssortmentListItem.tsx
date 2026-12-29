import Link from 'next/link';
import { IRoleAction } from '../../../gql/types';

import { useIntl } from 'react-intl';
import { useRouter } from 'next/router';
import Badge from '@/components/ui/Badge';
import MediaAvatar from '../../common/components/MediaAvatar';
import Table from '../../common/components/Table';
import TableActionsMenu from '../../common/components/TableActionsMenu';
import generateUniqueId from '../../common/utils/getUniqueId';
import useAuth from '../../Auth/useAuth';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useUpdateAssortment from '../hooks/useUpdateAssortment';
import useRemoveAssortment from '../hooks/useRemoveAssortment';
import SelectionCheckbox from '../../common/components/SelectionCheckbox';

const AssortmentListItem = ({
  assortment,
  showAvatar,
  isSelected = false,
  onToggleSelect = undefined,
  showCheckbox = false,
}) => {
  const { formatMessage } = useIntl();
  const router = useRouter();
  const { hasRole } = useAuth();
  const confirmAction = useConfirmAction();
  const { updateAssortment } = useUpdateAssortment();
  const { removeAssortment } = useRemoveAssortment();
  const STATUS = {
    true: formatMessage({ id: 'active', defaultMessage: 'Active' }),
    false: formatMessage({ id: 'in_active', defaultMessage: 'In-Active' }),
  };

  const handleEdit = () => {
    router.push(`/assortments?assortmentSlug=${generateUniqueId(assortment)}`);
  };

  const handleDelete = async () => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_assortment_warning',
        defaultMessage:
          'This action will permanently delete this assortment and all associated data. Are you sure you want to continue?',
      }),
      okText: formatMessage({
        id: 'delete_assortment',
        defaultMessage: 'Delete Assortment',
      }),
      onConfirm: () => removeAssortment({ assortmentId: assortment._id }),
    });
  };

  const updateAssortmentSequence = async (e) => {
    if (e.target.value) {
      await updateAssortment({
        assortmentId: assortment?._id,
        assortment: { sequence: parseInt(e.target.value, 10) },
      });
    }
  };

  return (
    <Table.Row>
      {showCheckbox && (
        <Table.Cell>
          <SelectionCheckbox checked={isSelected} onChange={onToggleSelect} />
        </Table.Cell>
      )}
      <Table.Cell className="whitespace-nowrap">
        <div className="flex items-center text-sm text-text-primary">
          {showAvatar && (
            <MediaAvatar
              file={assortment?.media?.length && assortment.media[0].file}
              className="mr-3"
            />
          )}
          <Link
            href={`/assortments?assortmentSlug=${generateUniqueId(assortment)}`}
            className="text-text-primary"
          >
            {assortment?.texts?.title || (
              <>
                {assortment._id}{' '}
                <Badge
                  color="blue"
                  text={formatMessage({ id: 'name', defaultMessage: 'Name' })}
                />
              </>
            )}
          </Link>
        </div>
      </Table.Cell>

      <Table.Cell className="whitespace-nowrap">
        <Badge
          text={STATUS[assortment.isActive]}
          color={assortment.isActive ? 'emerald' : 'yellow'}
          square
        />
      </Table.Cell>

      <Table.Cell className="whitespace-nowrap">
        <div className="flex items-center text-sm text-text-primary">
          {assortment.isRoot && (
            <Badge
              text={formatMessage({
                id: 'root_assortment',
                defaultMessage: 'Root',
              })}
              color="stone"
              square
            />
          )}
        </div>
      </Table.Cell>

      <Table.Cell>
        <input
          type="number"
          id={`${assortment._id}-sequence`}
          className="text-center w-16 shadow-xs focus:ring-focus-ring dark:bg-slate-800 dark:border-slate-700 focus:border-slate-900 block text-sm border-slate-300 rounded-md mr-2 font-semibold text-text-primary"
          defaultValue={assortment?.sequence}
          onBlur={updateAssortmentSequence}
          disabled={!hasRole(IRoleAction.ManageAssortments)}
        />
      </Table.Cell>
      <Table.Cell className="text-right">
        <TableActionsMenu
          onEdit={handleEdit}
          onDelete={handleDelete}
          showEdit={true}
          showDelete={hasRole(IRoleAction.ManageAssortments)}
        />
      </Table.Cell>
    </Table.Row>
  );
};

export default AssortmentListItem;
