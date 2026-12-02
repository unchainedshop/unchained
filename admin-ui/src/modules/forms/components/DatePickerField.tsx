import classnames from 'classnames';
import { format } from 'date-fns';

import useField, { FieldHookProps } from '../hooks/useField';
import { validateDate } from '../lib/validators';
import FieldWrapper from './FieldWrapper';

const formatInputValue = (value: string, showTimeInput: boolean) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return showTimeInput
    ? format(date, "yyyy-MM-dd'T'HH:mm")
    : date.toISOString().split('T')[0];
};

const DatePickerField = ({
  validators = [],
  className,
  showTimeInput = false,
  ...props
}: FieldHookProps & { showTimeInput?: boolean }) => {
  const field = useField({
    validators: [...validators, validateDate],
    ...props,
  });

  return (
    <FieldWrapper {...field} className={props.containerClassName}>
      <input
        type={showTimeInput ? 'datetime-local' : 'date'}
        id={field.id ?? field.name}
        name={field.name}
        disabled={field.disabled}
        className={classnames(
          'relative mt-0 block w-full appearance-none rounded-md rounded-b-md border-1 border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-200 dark:bg-slate-900 placeholder-slate-400 shadow-xs focus:z-10  focus:outline-hidden focus:ring-2 focus:ring-slate-800',
          className,
          {
            'border-rose-700 placeholder:text-rose-300': !!field.error,
          },
        )}
        onChange={({ target: { value } }) =>
          field.setValue(
            showTimeInput && value ? new Date(value).toISOString() : value,
          )
        }
        onBlur={field.onBlur}
        value={formatInputValue(field.value, showTimeInput)}
        placeholder={field.placeholder}
        autoComplete={field.autoComplete || 'off'}
        required={field.required}
      />
    </FieldWrapper>
  );
};

export default DatePickerField;
