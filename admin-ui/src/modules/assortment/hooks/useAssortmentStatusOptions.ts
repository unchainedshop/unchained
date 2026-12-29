import { useIntl } from 'react-intl';
import {
  IRoleAction,
  IUpdateAssortmentMutationVariables,
} from '../../../gql/types';
import useAuth from '../../Auth/useAuth';
import useRunAction from '../../common/hooks/useRunAction';
import useUpdateAssortment from './useUpdateAssortment';

/** Options to activate an assortment and to move it between root and leaf. */
const useAssortmentStatusOptions = ({
  assortmentId,
  isActive,
  isRoot,
}: {
  assortmentId?: string;
  isActive?: boolean;
  isRoot?: boolean;
}) => {
  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const { updateAssortment } = useUpdateAssortment();
  const runAction = useRunAction();
  const disable = !hasRole(IRoleAction.ManageAssortments);

  const update = (
    assortment: IUpdateAssortmentMutationVariables['assortment'],
    successMessage: string,
  ) =>
    runAction({
      action: () => updateAssortment({ assortmentId, assortment }),
      successMessage,
    });

  const activeOptions = [
    {
      id: 'active',
      title: formatMessage({ id: 'activate', defaultMessage: 'Activate' }),
      selectedTitle: formatMessage({
        id: 'activated',
        defaultMessage: 'Activated',
      }),
      description: formatMessage({
        id: 'activate_assortment_description',
        defaultMessage: 'Will be visible on search',
      }),
      current: isActive,
      disable,
      bgColor: 'emerald',
      onClick: () =>
        update(
          { isActive: true },
          formatMessage({
            id: 'assortment_activated',
            defaultMessage: 'Assortment activated successfully',
          }),
        ),
    },
    {
      id: 'in-active',
      title: formatMessage({ id: 'deactivate', defaultMessage: 'Deactivate' }),
      selectedTitle: formatMessage({
        id: 'deactivated',
        defaultMessage: 'Deactivated',
      }),
      description: formatMessage({
        id: 'deactivate_assortment_description',
        defaultMessage: 'Will not be visible on search',
      }),
      current: !isActive,
      disable,
      bgColor: 'amber',
      onClick: () =>
        update(
          { isActive: false },
          formatMessage({
            id: 'assortment_deactivated',
            defaultMessage: 'Assortment deactivated successfully',
          }),
        ),
    },
  ];

  const rootOptions = [
    {
      id: 'root',
      title: formatMessage({ id: 'make_root', defaultMessage: 'Make root' }),
      selectedTitle: formatMessage({ id: 'root', defaultMessage: 'Root' }),
      description: formatMessage({
        id: 'root_assortment_description',
        defaultMessage: 'Can not be assigned as a child of another assortment ',
      }),
      current: isRoot,
      disable,
      bgColor: 'stone',
      onClick: () =>
        update(
          { isRoot: true },
          formatMessage({
            id: 'assortment_changed_to_root',
            defaultMessage: 'Assortment changed to root',
          }),
        ),
    },
    {
      id: 'leaf',
      title: formatMessage({ id: 'make_leaf', defaultMessage: 'Make leaf' }),
      selectedTitle: formatMessage({ id: 'leaf', defaultMessage: 'Leaf' }),
      description: formatMessage({
        id: 'leaf_assortment_description',
        defaultMessage: 'Can be assigned as a child of another assortment ',
      }),
      current: !isRoot,
      disable,
      bgColor: 'emerald',
      onClick: () =>
        update(
          { isRoot: false },
          formatMessage({
            id: 'assortment_changed_to_leaf',
            defaultMessage: 'Assortment changed to leaf',
          }),
        ),
    },
  ];

  return { activeOptions, rootOptions };
};

export default useAssortmentStatusOptions;
