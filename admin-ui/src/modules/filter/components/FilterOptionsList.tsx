import { useIntl } from 'react-intl';

import useRemoveFilterOption from '../hooks/useRemoveFilterOption';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import FilterOptionsListItem from './FilterOptionsListItem';
import useApp from '../../common/hooks/useApp';

const FilterOptionsList = ({ filterId, options }) => {
  const { formatMessage } = useIntl();
  const confirmAction = useConfirmAction();
  const { selectedLocale } = useApp();
  const { removeFilterOption } = useRemoveFilterOption();

  const onRemoveFilterOption = async (filterOptionValue) => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_filter_option_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this filter option? ',
      }),
      okText: formatMessage({
        id: 'delete_filter_option',
        defaultMessage: 'Delete option',
      }),
      onConfirm: () => removeFilterOption({ filterId, filterOptionValue }),
      successMessage: formatMessage({
        id: 'filter_option_deleted',
        defaultMessage: 'Filter option deleted successfully',
      }),
    });
  };

  return (
    <div>
      <ul className="-my-5 divide-y divide-slate-200 dark:divide-slate-700 pb-3 ">
        {options.map((option) => (
          <FilterOptionsListItem
            filterId={filterId}
            key={`${option._id}${selectedLocale}`}
            option={option}
            onDelete={onRemoveFilterOption}
          />
        ))}
      </ul>
    </div>
  );
};

export default FilterOptionsList;
