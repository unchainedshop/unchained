import clsx from 'clsx';

import useField, {
  CommonFieldProps,
} from '../../../modules/forms/hooks/useField';

const CheckboxField = (props: CommonFieldProps) => {
  const { disabled, labelClassName, containerClassName, inputClassName } =
    props;
  const field = useField({ ...props, type: 'checkbox' });
  return (
    <div
      className={clsx(
        '',
        {
          'text-rose-600': !!field.error,
          checkbox: true,
          disabled: field.disabled,
          required: field.required,
        },
        containerClassName,
      )}
    >
      <input
        {...field.ariaProps}
        checked={!!field.value}
        disabled={disabled}
        id={field.name}
        name={field.name}
        onChange={field.onChange}
        onBlur={field.onBlur}
        type="checkbox"
        className={clsx(
          'h-4 w-4 rounded-xs border-border-default bg-white dark:!bg-slate-800 text-indigo-600 dark:text-slate-200 focus:ring-focus-ring',
          inputClassName,
          props.className,
        )}
      />
      <label
        htmlFor={field.name}
        className={clsx('text-sm text-text-primary', labelClassName, {
          'text-danger': !!field.error,
        })}
      >
        {field.label}
      </label>
      {field.error && (
        <span id={`${field.name}-error`} role="alert" className="sr-only">
          {field.error}
        </span>
      )}
    </div>
  );
};

export default CheckboxField;
