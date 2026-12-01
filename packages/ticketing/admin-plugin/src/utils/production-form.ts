// Values of the production forms and the ticketing inputs built from them. Pure, so it runs in
// node --test. Dates are local datetime values.
// The admin-ui useForm turns blank top-level fields into null, so every text may be null.
import { fromDateTimeLocalValue, toDateTimeLocalValue } from './dates.ts';

type FormText = string | null | undefined;

export type OnSaleValue = 'inherit' | 'open' | 'closed';

/** A sale time is a date or minutes before the start; the form keeps both and a mode. */
export type SaleTimeMode = 'at' | 'beforeStart';

export interface SaleRulesFormValues {
  onSale: OnSaleValue | null;
  salesStartMode: SaleTimeMode | null;
  salesStart: FormText;
  salesStartMinutes: FormText;
  salesEndMode: SaleTimeMode | null;
  salesEnd: FormText;
  salesEndMinutes: FormText;
  maxPerOrder: FormText;
}

export interface TicketSaleTime {
  at?: string | null;
  minutesBeforeStart?: number | null;
}

export interface TicketSaleRules {
  onSale?: boolean | null;
  salesStart?: TicketSaleTime | null;
  salesEnd?: TicketSaleTime | null;
  maxPerOrder?: number | null;
}

const CATEGORY_CODE = /^[a-z0-9][a-z0-9_-]*$/;
const WHOLE = /^\d+$/;
const SUPPLY = /^(-1|\d+)$/;
const MINUTES = /^-?\d+$/;

const str = (value: unknown) => (value === null || value === undefined ? '' : String(value)).trim();

const toNumber =
  (pattern: RegExp) =>
  (value: FormText): number => {
    const text = str(value);
    if (!text) return null;
    return pattern.test(text) ? Number(text) : NaN;
  };

/** A whole number of 0 or more; null when blank, NaN otherwise. */
export const toCount = toNumber(WHOLE);

/** A supply: a whole number of 0 (sold out) or more, or -1 for no limit; null when blank. */
export const toSupply = toNumber(SUPPLY);

export const UNLIMITED = -1;

export const isCategoryCode = (value: FormText) => CATEGORY_CODE.test(str(value));

const isInvalid = (value: number) => Number.isNaN(value);

const text = (value: unknown) => (value === null || value === undefined ? '' : String(value));

const isMinutes = (time?: TicketSaleTime | null) =>
  time?.minutesBeforeStart !== null && time?.minutesBeforeStart !== undefined;

export function fromTicketSaleRules(rules?: TicketSaleRules | null): SaleRulesFormValues {
  const onSale: OnSaleValue =
    rules?.onSale === true ? 'open' : rules?.onSale === false ? 'closed' : 'inherit';
  return {
    onSale,
    salesStartMode: isMinutes(rules?.salesStart) ? 'beforeStart' : 'at',
    salesStart: toDateTimeLocalValue(rules?.salesStart?.at),
    salesStartMinutes: text(rules?.salesStart?.minutesBeforeStart),
    salesEndMode: isMinutes(rules?.salesEnd) ? 'beforeStart' : 'at',
    salesEnd: toDateTimeLocalValue(rules?.salesEnd?.at),
    salesEndMinutes: text(rules?.salesEnd?.minutesBeforeStart),
    maxPerOrder: text(rules?.maxPerOrder),
  };
}

/** Every rule of the form: a blank rule or "inherit" clears it (null). */
export function toTicketSaleRulesInput(
  values: Partial<SaleRulesFormValues>,
): { input: Required<TicketSaleRules> } | { errors: string[] } {
  const errors: string[] = [];
  const saleTime = (key: 'salesStart' | 'salesEnd'): TicketSaleTime | null => {
    const relative = values[`${key}Mode`] === 'beforeStart';
    const value = str(relative ? values[`${key}Minutes`] : values[key]);
    if (!value) return null;
    if (relative) {
      const minutesBeforeStart = Number(value);
      if (
        MINUTES.test(value) &&
        minutesBeforeStart >= -2_147_483_648 &&
        minutesBeforeStart <= 2_147_483_647
      ) {
        return { minutesBeforeStart };
      }
      errors.push(`${key}Minutes`);
      return null;
    }
    const parsed = fromDateTimeLocalValue(value);
    if (Number.isNaN(parsed.getTime())) {
      errors.push(key);
      return null;
    }
    return { at: parsed.toISOString() };
  };
  const salesStart = saleTime('salesStart');
  const salesEnd = saleTime('salesEnd');
  const maxPerOrder = toCount(values.maxPerOrder);
  if (isInvalid(maxPerOrder)) errors.push('maxPerOrder');
  if (errors.length) return { errors };
  const onSale = values.onSale || 'inherit';
  return {
    input: {
      onSale: onSale === 'inherit' ? null : onSale === 'open',
      salesStart,
      salesEnd,
      maxPerOrder,
    },
  };
}

/** The createTicketProduction input of the new production form, or the invalid fields. */
export function toCreateTicketProductionInput(
  values: { title?: FormText; subtitle?: FormText; tags?: string[] | null; location?: FormText },
  { locale }: { locale: string },
): { input: Record<string, any> } | { errors: string[] } {
  const title = str(values.title);
  if (!title) return { errors: ['title'] };
  const subtitle = str(values.subtitle);
  const location = str(values.location);
  return {
    input: {
      texts: [{ locale, title, ...(subtitle && { subtitle }) }],
      ...(values.tags?.length && { tags: values.tags }),
      ...(location && { location }),
    },
  };
}

export interface ProductionEventFormValues extends SaleRulesFormValues {
  location: FormText;
  durationMinutes: FormText;
  doorsOpenMinutesBefore: FormText;
}

export function productionEventFormValues(production: any): ProductionEventFormValues {
  const details = production?.ticketProduction;
  return {
    location: text(details?.location),
    durationMinutes: text(details?.durationMinutes),
    doorsOpenMinutesBefore: text(details?.doorsOpenMinutesBefore),
    ...fromTicketSaleRules(details?.saleRules),
  };
}

/** The updateTicketProduction input of the event form: every detail and rule, blanks clear them. */
export function toUpdateTicketProductionInput(
  values: Partial<ProductionEventFormValues>,
): { input: Record<string, any> } | { errors: string[] } {
  const errors: string[] = [];
  const durationMinutes = toCount(values.durationMinutes);
  if (isInvalid(durationMinutes)) errors.push('durationMinutes');
  const doorsOpenMinutesBefore = toCount(values.doorsOpenMinutesBefore);
  if (isInvalid(doorsOpenMinutesBefore)) errors.push('doorsOpenMinutesBefore');
  const saleRules = toTicketSaleRulesInput(values);
  if ('errors' in saleRules) errors.push(...saleRules.errors);
  if (errors.length || !('input' in saleRules)) return { errors };
  return {
    input: {
      location: str(values.location) || null,
      durationMinutes,
      doorsOpenMinutesBefore,
      saleRules: saleRules.input,
    },
  };
}

type GridRow = { cells: Record<string, any>; products: any[] } | null;

const productOf = (row: GridRow, code: string | null) => (code ? row?.cells[code] : row?.products[0]);

const withoutNull = <T extends Record<string, unknown>>(value: T) =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== null)) as Partial<T>;

export interface PerformanceEditFormValues {
  startsAt: string;
  /** Blank: taken over from the production. */
  location: string;
  durationMinutes: string;
  doorsOpenMinutesBefore: string;
  saleRules: SaleRulesFormValues;
  /** Supply per category code ('' without categories). */
  tickets: Record<string, { supply: string }>;
}

const PERFORMANCE_DETAILS = ['location', 'durationMinutes', 'doorsOpenMinutesBefore'] as const;

/** The form of a performance row (see buildPerformanceGrid), or of a new one without row. */
export function performanceFormValues(
  row: { startsAt: string; cells: Record<string, any>; products: any[] } | null,
  columns: (string | null)[],
): PerformanceEditFormValues {
  const first = productOf(row, columns[0]);
  const event = first?.event;
  const overridden: string[] = event?.overridden ?? [];
  const detail = (key: (typeof PERFORMANCE_DETAILS)[number]) =>
    overridden.includes(key) ? text(event?.[key]) : '';
  return {
    startsAt: toDateTimeLocalValue(row?.startsAt),
    location: detail('location'),
    durationMinutes: detail('durationMinutes'),
    doorsOpenMinutesBefore: detail('doorsOpenMinutesBefore'),
    saleRules: fromTicketSaleRules(event?.ownSaleRules),
    tickets: Object.fromEntries(
      columns.map((code) => [
        code ?? '',
        { supply: text(productOf(row, code)?.contractConfiguration?.supply) },
      ]),
    ),
  };
}

/**
 * The input of addTicketPerformance (without initial values) or updateTicketPerformance: the
 * start when it is new or changed, and the details, sale rules and tickets that changed.
 */
export function toTicketPerformanceInput(
  values: PerformanceEditFormValues,
  initial: PerformanceEditFormValues | null,
): { input: Record<string, any> } | { errors: string[] } {
  const errors: string[] = [];
  const input: Record<string, any> = {};
  const startsAt = fromDateTimeLocalValue(str(values.startsAt));
  if (!startsAt || Number.isNaN(startsAt.getTime())) errors.push('startsAt');
  else if (!initial || values.startsAt !== initial.startsAt) input.startsAt = startsAt.toISOString();

  for (const key of PERFORMANCE_DETAILS) {
    if (initial && values[key] === initial[key]) continue;
    if (key === 'location') {
      if (str(values.location) || initial) input.location = str(values.location) || null;
      continue;
    }
    const value = toCount(values[key]);
    if (isInvalid(value)) errors.push(key);
    else if (value !== null || initial) input[key] = value;
  }

  const saleRules = toTicketSaleRulesInput(values.saleRules);
  if ('errors' in saleRules) errors.push(...saleRules.errors);
  else {
    const previous = initial && toTicketSaleRulesInput(initial.saleRules);
    const changed = Object.fromEntries(
      Object.entries(saleRules.input).filter(
        ([key, value]) =>
          !previous ||
          'errors' in previous ||
          JSON.stringify(value) !== JSON.stringify(previous.input[key as keyof TicketSaleRules]),
      ),
    );
    if (Object.keys(changed).length) input.saleRules = changed;
  }

  const tickets = Object.entries(values.tickets).flatMap(([code, ticket]) => {
    const before = initial?.tickets[code];
    const supply = toSupply(ticket.supply);
    if (isInvalid(supply)) errors.push(`tickets.${code}.supply`);
    const changed = withoutNull({
      supply: ticket.supply !== (before?.supply ?? '') ? supply : null,
    });
    return Object.keys(changed).length ? [{ ...(code && { category: code }), ...changed }] : [];
  });
  if (tickets.length) input.tickets = tickets;
  if (errors.length) return { errors };
  return { input };
}
