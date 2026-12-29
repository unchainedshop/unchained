import clsx from 'clsx';
import { Fragment } from 'react';
import { Listbox, Transition } from '@headlessui/react';
import { CheckIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import { useIntl } from 'react-intl';

type SelectOptionsProp = {
  id: string;
  title: string;
  selectedTitle?: string;
  onClick: () => unknown;
  description?: string;
  disable?: boolean;
  current: boolean;
  bgColor: string;
};

type ColorConfig = {
  button: string;
  hover: string;
  focus: string;
  dropdown: string;
  description: string;
};

const colorConfigs: Record<string, ColorConfig> = {
  green: {
    button:
      'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700',
    hover: 'hover:bg-emerald-100 dark:hover:bg-emerald-900/50',
    focus: 'focus:ring-emerald-500',
    dropdown:
      'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-700',
    description: 'text-emerald-600 dark:text-emerald-400',
  },
  amber: {
    button:
      'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700',
    hover: 'hover:bg-amber-100 dark:hover:bg-amber-900/50',
    focus: 'focus:ring-amber-500',
    dropdown:
      'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700',
    description: 'text-amber-600 dark:text-amber-400',
  },
  slate: {
    button:
      'bg-surface text-text-secondary border border-slate-200 dark:border-slate-600',
    hover: 'hover:bg-slate-100 dark:hover:bg-slate-600',
    focus: 'focus:ring-focus-ring',
    dropdown:
      'text-text-secondary bg-surface border border-slate-200 dark:border-slate-600',
    description: 'text-text-secondary',
  },
  stone: {
    button:
      'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700',
    hover: 'hover:bg-stone-100 dark:hover:bg-stone-700',
    focus: 'focus:ring-stone-500',
    dropdown:
      'text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700',
    description: 'text-stone-600 dark:text-stone-400',
  },
  emerald: {
    button:
      'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700',
    hover: 'hover:bg-emerald-100 dark:hover:bg-emerald-900/50',
    focus: 'focus:ring-emerald-500',
    dropdown:
      'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-700',
    description: 'text-emerald-600 dark:text-emerald-400',
  },
};

const SelectOptions = ({
  options,
  type,
}: {
  options: SelectOptionsProp[];
  type?: string;
}) => {
  const select = options?.find(({ current }) => current) || options?.[0];
  const { formatMessage } = useIntl();

  if (!select?.id || !options?.length) return null;

  const colorConfig = colorConfigs[select.bgColor] || colorConfigs.emerald;

  const getOptionClasses = (option: SelectOptionsProp) => {
    const config = colorConfigs[option.bgColor] || colorConfigs.emerald;
    return config.dropdown;
  };

  return (
    <Listbox value={select} onChange={(option) => option.onClick()}>
      {({ open }) => (
        <div id={select.id}>
          <Listbox.Label className="sr-only">
            {formatMessage(
              {
                id: 'select_options_toggle',
                defaultMessage: 'Change {type} status',
              },
              {
                type,
              },
            )}
          </Listbox.Label>
          <div className="relative">
            <Listbox.Button
              className={clsx(
                'inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 h-[38px]',
                colorConfig.button,
                colorConfig.hover,
                colorConfig.focus,
              )}
            >
              <CheckIcon className="h-4 w-4" aria-hidden="true" />
              <span>{select?.selectedTitle || select.title}</span>
              <ChevronDownIcon
                className={clsx(
                  'h-4 w-4 -mr-1 transition-transform duration-200',
                  open && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </Listbox.Button>

            <Transition
              show={open}
              as={Fragment}
              leave="transition ease-in duration-100"
              leaveFrom="opacity-100"
              leaveTo="opacity-0"
            >
              <Listbox.Options className="mt-1 absolute right-0 z-10 w-64 origin-top-right divide-y divide-slate-200 dark:divide-slate-600 overflow-hidden rounded-md bg-surface shadow-lg ring-1 ring-black dark:ring-slate-600 ring-opacity-5 dark:ring-opacity-50 focus:outline-hidden">
                {options.map((option) => (
                  <Listbox.Option
                    key={option.title}
                    className={clsx(
                      'relative select-none p-3 text-sm data-focus:bg-surface-raised',
                      option.disable
                        ? 'cursor-not-allowed opacity-50'
                        : 'cursor-pointer',
                    )}
                    value={option}
                    disabled={option.disable}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={clsx(
                            'inline-flex items-center rounded-md px-2 py-1 text-xs font-medium',
                            getOptionClasses(option),
                          )}
                        >
                          {option.title}
                        </span>
                        {option.id === select.id && (
                          <CheckIcon
                            className="h-4 w-4 text-text-secondary"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      {option?.description && (
                        <div className="mt-2 ms-1 text-sm text-text-secondary">
                          {option.description}
                        </div>
                      )}
                    </div>
                  </Listbox.Option>
                ))}
              </Listbox.Options>
            </Transition>
          </div>
        </div>
      )}
    </Listbox>
  );
};

export default SelectOptions;
