import { useIntl } from 'react-intl';
import { IRoleAction } from '../../../gql/types';
import useAuth from '../../Auth/useAuth';
import useRunAction from '../../common/hooks/useRunAction';
import useUpdateFilter from './useUpdateFilter';

/** Options to activate or deactivate a filter. */
const useFilterStatusOptions = ({
  filterId,
  isActive,
}: {
  filterId?: string;
  isActive?: boolean;
}) => {
  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const { updateFilter } = useUpdateFilter();
  const runAction = useRunAction();
  const disable = !hasRole(IRoleAction.ManageFilters);

  return [
    {
      id: 'activate',
      title: formatMessage({ id: 'activate', defaultMessage: 'Activate' }),
      selectedTitle: formatMessage({ id: 'active', defaultMessage: 'Active' }),
      current: isActive,
      disable,
      bgColor: 'green',
      onClick: () =>
        runAction({
          action: () => updateFilter({ filterId, filter: { isActive: true } }),
          successMessage: formatMessage({
            id: 'filter_activated',
            defaultMessage: 'Filter activated!',
            description: 'shown on successful toggle of filter status',
          }),
        }),
    },
    {
      id: 'deactivate',
      title: formatMessage({ id: 'deactivate', defaultMessage: 'Deactivate' }),
      selectedTitle: formatMessage({
        id: 'deactivated',
        defaultMessage: 'Deactivated',
      }),
      current: !isActive,
      disable,
      bgColor: 'slate',
      onClick: () =>
        runAction({
          action: () => updateFilter({ filterId, filter: { isActive: false } }),
          successMessage: formatMessage({
            id: 'filter_deactivated',
            defaultMessage: 'Filter deactivated!',
            description: 'shown on successful toggle of filter status',
          }),
        }),
    },
  ];
};

export default useFilterStatusOptions;
