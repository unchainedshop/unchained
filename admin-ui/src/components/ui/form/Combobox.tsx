import { useState, useMemo } from 'react';
import {
  Combobox as HeadlessCombobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
  ComboboxButton,
} from '@headlessui/react';
import { CheckIcon, ChevronUpDownIcon } from '@heroicons/react/20/solid';
import clsx from 'clsx';
import { useIntl } from 'react-intl';
import Badge from '../Badge';

export interface IComboboxOption {
  label: string;
  value: string;
}

interface ComboboxProps {
  options: IComboboxOption[];
  value?: string | string[];
  onChange: (value: string | string[] | null) => void;
  onSearch?: (query: string) => void;
  placeholder?: string;
  multiple?: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
}

const Combobox = ({
  options,
  value,
  onChange,
  onSearch,
  placeholder,
  multiple = false,
  isLoading = false,
  disabled = false,
  name,
  id,
  className,
}: ComboboxProps) => {
  const { formatMessage } = useIntl();
  const [query, setQuery] = useState('');

  const filteredOptions = useMemo(() => {
    if (onSearch) return options;
    if (!query) return options;
    return options.filter((opt) =>
      opt.label.toLowerCase().includes(query.toLowerCase()),
    );
  }, [options, query, onSearch]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value;
    setQuery(q);
    onSearch?.(q);
  };

  const selectedLabels = useMemo(() => {
    if (!multiple || !Array.isArray(value)) return [];
    return value
      .map((v) => options.find((o) => o.value === v))
      .filter(Boolean) as IComboboxOption[];
  }, [value, options, multiple]);

  const displayValue = useMemo(() => {
    if (multiple) return '';
    if (!value || Array.isArray(value)) return '';
    return options.find((o) => o.value === value)?.label || '';
  }, [value, options, multiple]);

  const removeOption = (removed: string) =>
    onChange((value as string[]).filter((entry) => entry !== removed));

  // both variants render the same input and listbox
  const field = (
    <div className={clsx('relative', !multiple && className)}>
      <ComboboxInput
        id={id}
        className={clsx(
          'w-full rounded-md border border-border-default bg-surface-input pr-10 text-sm text-text-primary placeholder:text-text-muted shadow-xs focus:outline-hidden focus:ring-2 focus:ring-focus-ring',
          multiple ? 'py-2 pl-3' : 'py-2.5 pl-4',
        )}
        placeholder={
          placeholder ??
          formatMessage({ id: 'search', defaultMessage: 'Search' })
        }
        onChange={handleInputChange}
        displayValue={() => query || displayValue}
      />
      <ComboboxButton
        aria-label={formatMessage({
          id: 'toggle_options',
          defaultMessage: 'Show options',
        })}
        className="absolute inset-y-0 right-0 flex items-center pr-2"
      >
        <ChevronUpDownIcon
          className="h-5 w-5 text-text-muted"
          aria-hidden="true"
        />
      </ComboboxButton>
      <ComboboxOptions className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md bg-surface border border-border-subtle py-1 text-sm shadow-lg focus:outline-hidden">
        {isLoading ? (
          <div className="px-4 py-2 text-text-muted">
            {formatMessage({ id: 'loading', defaultMessage: 'Loading ...' })}
          </div>
        ) : filteredOptions.length === 0 ? (
          <div className="px-4 py-2 text-text-muted">
            {formatMessage({
              id: 'no_results_found',
              defaultMessage: 'No results found',
            })}
          </div>
        ) : (
          filteredOptions.map((opt) => (
            <ComboboxOption
              key={opt.value}
              value={opt.value}
              className="group relative cursor-pointer select-none py-2 pl-10 pr-4 text-text-primary data-focus:bg-surface-raised"
            >
              {({ selected }) => (
                <>
                  <span
                    className={clsx(
                      'block truncate',
                      selected && 'font-medium',
                    )}
                  >
                    {opt.label}
                  </span>
                  {selected && (
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-accent">
                      <CheckIcon className="h-5 w-5" aria-hidden="true" />
                    </span>
                  )}
                </>
              )}
            </ComboboxOption>
          ))
        )}
      </ComboboxOptions>
    </div>
  );

  if (multiple) {
    return (
      <div className={className}>
        {selectedLabels.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-2">
            {selectedLabels.map((opt) => (
              <Badge
                key={opt.value}
                text={opt.label}
                color="slate"
                onClick={() => removeOption(opt.value)}
              />
            ))}
          </div>
        )}
        <HeadlessCombobox
          value={(value as string[]) || []}
          onChange={onChange as (value: string[]) => void}
          multiple
          disabled={disabled}
          name={name}
          immediate
        >
          {field}
        </HeadlessCombobox>
      </div>
    );
  }

  return (
    <HeadlessCombobox
      value={value || null}
      onChange={onChange}
      disabled={disabled}
      name={name}
    >
      {field}
    </HeadlessCombobox>
  );
};

export default Combobox;
