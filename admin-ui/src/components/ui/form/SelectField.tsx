import clsx from 'clsx';

import useField, {
  FieldHookProps,
} from '../../../modules/forms/hooks/useField';
import FieldWrapper from './FieldWrapper';

import type { JSX } from 'react';

export interface SelectFieldOptions {
  [key: string]: string | JSX.Element;
}

interface SelectFieldProps extends FieldHookProps {
  options: SelectFieldOptions;
}

const SelectField = (props: SelectFieldProps) => {
  const { options, ...field } = useField(props);
  const { className } = props || { className: '' };
  return (
    <FieldWrapper {...field}>
      <div className="select-wrap">
        <select
          {...field.ariaProps}
          className={clsx(
            'block w-full bg-surface-input rounded-md border-1 border-border-default py-2.5 pl-3 pr-10 text-base text-text-primary shadow-xs  focus:outline-hidden focus:ring-2 focus:ring-focus-ring sm:text-sm',
            className,
            {
              'border-rose-700 text-rose-600 dark:border-rose-500 dark:text-rose-400':
                !!field.error,
            },
          )}
          disabled={field.disabled}
          id={field.name}
          name={field.name}
          onChange={field.onChange}
          onBlur={field.onBlur}
          value={field.value}
        >
          <option
            className="text-text-secondary"
            value=""
            disabled={field.required}
            hidden={field.required}
          >
            {field.placeholder || field.label}
          </option>

          {Object.entries(options).map(([value, display]: any) => (
            <option className="text-text-secondary" key={value} value={value}>
              {display}
            </option>
          ))}
        </select>
      </div>
    </FieldWrapper>
  );
};

export default SelectField;
