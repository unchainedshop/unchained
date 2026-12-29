import { useIntl } from 'react-intl';

interface SelectionCheckboxProps {
  checked: boolean;
  onChange: () => void;
  /** Set for the checkbox of the table head that selects all rows. */
  all?: boolean;
}

/** Selects a table row for a bulk action. */
const SelectionCheckbox = ({
  checked,
  onChange,
  all = false,
}: SelectionCheckboxProps) => {
  const { formatMessage } = useIntl();

  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={onChange}
      onClick={(event) => event.stopPropagation()}
      aria-label={
        all
          ? formatMessage({
              id: 'select_all_rows',
              defaultMessage: 'Select all',
            })
          : formatMessage({ id: 'select_row', defaultMessage: 'Select row' })
      }
      className="h-4 w-4 cursor-pointer rounded border-border-default focus:ring-focus-ring"
    />
  );
};

export default SelectionCheckbox;
