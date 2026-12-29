import clsx from 'clsx';
import { format } from 'date-fns';

import useField, {
  FieldHookProps,
} from '../../../modules/forms/hooks/useField';
import { validateDate } from '../../../modules/forms/lib/validators';
import FieldWrapper from './FieldWrapper';

const DatePickerField = ({
  validators = [],
  className,
  containerClassName,
  showTimeInput = false,
  ...props
}: FieldHookProps & { showTimeInput?: boolean }) => {
  const field = useField({
    validators: [...validators, validateDate],
    ...props,
  });

  const toInputValue = (value) => {
    if (!value) return '';
    if (showTimeInput) return format(new Date(value), "yyyy-MM-dd'T'HH:mm");
    return new Date(value).toISOString().split('T')[0];
  };

  return (
    <FieldWrapper {...field} className={containerClassName}>
      <input
        {...field.ariaProps}
        type={showTimeInput ? 'datetime-local' : 'date'}
        id={field.name}
        name={field.name}
        disabled={field.disabled}
        className={clsx(
          'relative mt-0 block w-full appearance-none rounded-md rounded-b-md border-1 border-border-default px-4 py-2.5 text-sm text-text-primary dark:bg-slate-900 placeholder-slate-400 shadow-xs focus:z-10  focus:outline-hidden focus:ring-2 focus:ring-focus-ring',
          className,
          {
            'border-rose-700 placeholder:text-rose-300': !!field.error,
          },
        )}
        onChange={(event) =>
          showTimeInput
            ? field.setValue(
                event.target.value ? new Date(event.target.value) : null,
                true,
              )
            : field.onChange(event)
        }
        onBlur={field.onBlur}
        value={toInputValue(field.value)}
        placeholder={field.placeholder}
        autoComplete="off"
      />
    </FieldWrapper>
  );
};

export default DatePickerField;
