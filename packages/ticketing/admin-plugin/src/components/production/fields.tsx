import { useIntl } from 'react-intl';
import { FieldWrapper, FormErrors, SelectField, TextField } from '@unchainedshop/admin-ui/form';
import { useField, useFormContext } from '@unchainedshop/admin-ui/hooks';
import type { SaleRulesFormValues } from '../../utils/production-form.ts';

/** The message of a failed mutation: the GraphQL error when there is one. */
export const errorMessage = (error) =>
  error?.errors?.[0]?.message ?? error?.graphQLErrors?.[0]?.message ?? error?.message;

/** The footer of an admin-ui form card: why the form was not saved, then its buttons. */
export const FormFooter = ({ children, displayFieldErrors = false }) => (
  <>
    <div className="px-5">
      <FormErrors displayFieldErrors={displayFieldErrors} />
    </div>
    <div className="flex justify-end gap-3 border-t border-t-border-subtle bg-surface-subtle p-5">
      {children}
    </div>
  </>
);

/** A date and time in the browser's time zone, styled like the admin-ui date field. */
export const DateTimeField = ({ className = '', ...props }: Record<string, any>) => {
  const field = useField(props);
  return (
    <FieldWrapper {...field} className={props.containerClassName}>
      <input
        type="datetime-local"
        id={field.name}
        name={field.name}
        disabled={field.disabled}
        className={[
          'relative mt-0 block w-full appearance-none rounded-md border-1 border-border-default px-4 py-2.5 text-sm text-text-primary shadow-xs placeholder-slate-400 focus:z-10 focus:outline-hidden focus:ring-2 focus:ring-focus-ring dark:bg-slate-900',
          className,
          field.error ? 'border-rose-700 placeholder:text-rose-300' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onChange={field.onChange}
        onBlur={field.onBlur}
        value={field.value || ''}
        autoComplete="off"
      />
    </FieldWrapper>
  );
};

/** A sale time: a date, or minutes before the start of each date (negative: after it). */
const SaleTimeField = ({ name, label }: { name: 'salesStart' | 'salesEnd'; label: string }) => {
  const { formatMessage } = useIntl();
  const { rhf } = useFormContext() as any;
  const mode = rhf?.watch(`${name}Mode`);
  return (
    <div className="grid grid-cols-2 items-end gap-4">
      <SelectField
        name={`${name}Mode`}
        label={label}
        options={{
          at: formatMessage({ id: 'sale_time_at', defaultMessage: 'At a date' }),
          beforeStart: formatMessage({
            id: 'sale_time_before_start',
            defaultMessage: 'Before the start',
          }),
        }}
      />
      {mode === 'beforeStart' ? (
        <TextField
          name={`${name}Minutes`}
          type="number"
          label={formatMessage({
            id: 'sale_time_minutes',
            defaultMessage: 'Minutes (negative: after the start)',
          })}
        />
      ) : (
        <DateTimeField
          name={name}
          label={formatMessage({ id: 'sale_time_date', defaultMessage: 'Date and time' })}
        />
      )}
    </div>
  );
};

/**
 * The sale rules as form fields (onSale, maxPerOrder, salesStart, salesEnd). With `inherited` (a
 * date of a production) the production's rules are shown as help.
 */
export const SaleRulesFields = ({ inherited = null }: { inherited?: SaleRulesFormValues | null }) => {
  const { formatMessage } = useIntl();
  const onSaleOptions = {
    inherit: inherited
      ? formatMessage({ id: 'sale_rules_inherit', defaultMessage: 'As the production' })
      : formatMessage({ id: 'sale_rules_unset', defaultMessage: 'Not restricted' }),
    open: formatMessage({ id: 'sale_rules_open', defaultMessage: 'On sale' }),
    closed: formatMessage({ id: 'sale_rules_closed', defaultMessage: 'Not on sale' }),
  };
  const describeSaleTime = (bound: 'salesStart' | 'salesEnd') => {
    if (inherited?.[`${bound}Mode`] !== 'beforeStart') {
      return inherited?.[bound]?.replace('T', ' ') || 'none';
    }
    const minutes = Number(inherited[`${bound}Minutes`]);
    if (!inherited[`${bound}Minutes`] || Number.isNaN(minutes)) return 'none';
    return formatMessage(
      {
        id: 'sale_time_relative',
        defaultMessage: '{minutes} minutes {after, select, true {after} other {before}} the start',
      },
      { minutes: Math.abs(minutes), after: String(minutes < 0) },
    );
  };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        name="onSale"
        label={formatMessage({ id: 'sale_rules_on_sale', defaultMessage: 'Sale' })}
        options={onSaleOptions}
      />
      <TextField
        name="maxPerOrder"
        type="number"
        label={formatMessage({
          id: 'sale_rules_max_per_order',
          defaultMessage: 'Tickets per category and order (max.)',
        })}
        placeholder={inherited?.maxPerOrder || ''}
      />
      <SaleTimeField
        name="salesStart"
        label={formatMessage({ id: 'sale_rules_sales_start', defaultMessage: 'Sale starts' })}
      />
      <SaleTimeField
        name="salesEnd"
        label={formatMessage({ id: 'sale_rules_sales_end', defaultMessage: 'Sale ends' })}
      />
      {inherited && (
        <p className="text-xs text-text-muted sm:col-span-2">
          {formatMessage(
            {
              id: 'sale_rules_inherited_summary',
              defaultMessage:
                'Empty rules are taken from the production: {onSale}{maxPerOrder, select, none {} other {, at most {maxPerOrder} per category and order}}{salesStart, select, none {} other {, from {salesStart}}}{salesEnd, select, none {} other {, until {salesEnd}}}.',
            },
            {
              onSale:
                !inherited.onSale || inherited.onSale === 'inherit'
                  ? formatMessage({ id: 'sale_rules_unset', defaultMessage: 'Not restricted' })
                  : onSaleOptions[inherited.onSale],
              maxPerOrder: inherited.maxPerOrder || 'none',
              salesStart: describeSaleTime('salesStart'),
              salesEnd: describeSaleTime('salesEnd'),
            },
          )}
        </p>
      )}
    </div>
  );
};
