import type { Product } from '@unchainedshop/core-products';
import { getTicketEventStart } from './event-details.ts';
import { TICKET_PRODUCTION_TAG } from './production.ts';

type TicketSaleTimeChoice = { at: Date | string } | { minutesBeforeStart: number };

/** A fixed date or elapsed minutes before the event starts. Negative minutes mean after the start. */
export type TicketSaleTime = Date | string | TicketSaleTimeChoice;

/** When and how many tickets of an event may be bought. Unset rules do not restrict the sale. */
export interface TicketSaleRules {
  /** false closes the sale, e.g. while the presale date is not known yet. */
  onSale?: boolean;
  /** Tickets can be bought from this moment on. */
  salesStart?: TicketSaleTime | null;
  /** Tickets can be bought until this moment. */
  salesEnd?: TicketSaleTime | null;
  /** The most tickets of this product one order may contain. */
  maxPerOrder?: number | null;
}

export const TICKET_SALE_RULE_KEYS = ['onSale', 'salesStart', 'salesEnd', 'maxPerOrder'] as const;

const isSet = (value: unknown) => value !== undefined && value !== null;

/** Reads a fixed date or a single choice from stored rules and TypeScript callers. */
export function toTicketSaleTime(value: unknown): TicketSaleTimeChoice | null {
  if (value instanceof Date || typeof value === 'string') return { at: value };
  if (!value || typeof value !== 'object') return null;
  const { at, minutesBeforeStart } = value as TicketSaleTimeInput;
  if (isSet(at) && isSet(minutesBeforeStart)) return null;
  if (at instanceof Date || typeof at === 'string') return { at };
  // GraphQL Int accepts signed 32-bit values.
  if (
    typeof minutesBeforeStart === 'number' &&
    Number.isInteger(minutesBeforeStart) &&
    minutesBeforeStart >= -2_147_483_648 &&
    minutesBeforeStart <= 2_147_483_647
  ) {
    return { minutesBeforeStart };
  }
  return null;
}

/** The sale rules stored in `meta.saleRules` of a performance, a standalone event or a production. */
export function readTicketSaleRules(meta?: Record<string, any> | null): TicketSaleRules {
  const stored = meta?.saleRules;
  if (!stored || typeof stored !== 'object') return {};
  return Object.fromEntries(
    TICKET_SALE_RULE_KEYS.filter((key) => isSet(stored[key])).map((key) => [key, stored[key]]),
  ) as TicketSaleRules;
}

/** The rules of a performance win over the defaults of its production; unset ones are inherited. */
export function mergeTicketSaleRules(
  production: TicketSaleRules,
  own: TicketSaleRules,
): TicketSaleRules {
  return { ...production, ...own };
}

/**
 * The moment a sale time stands for at an event, null when unset. Unreadable times and relative
 * ones of an event without a start are invalid dates, which close the sale.
 */
export function resolveTicketSaleTime(time: unknown, product: Product): Date | null {
  if (!isSet(time) || time === '') return null;
  const saleTime = toTicketSaleTime(time);
  if (!saleTime) return new Date(NaN);
  if ('at' in saleTime) return new Date(saleTime.at);
  const start = getTicketEventStart(product);
  return new Date(start ? start.getTime() - saleTime.minutesBeforeStart * 60_000 : NaN);
}

/**
 * The built-in sale rules of a ticket: its own `meta.saleRules`, completed by the `meta.saleRules`
 * of its production. The production is only looked up while a rule is unset.
 */
export async function getDefaultTicketSaleRules({
  product,
  getProxy,
}: {
  product: Pick<Product, 'meta'>;
  getProxy: () => Promise<Pick<Product, 'tags' | 'meta'> | null>;
}): Promise<TicketSaleRules> {
  const own = readTicketSaleRules(product.meta);
  if (TICKET_SALE_RULE_KEYS.every((key) => key in own)) return own;
  const proxy = await getProxy();
  if (!proxy?.tags?.includes(TICKET_PRODUCTION_TAG)) return own;
  return mergeTicketSaleRules(readTicketSaleRules(proxy.meta), own);
}

/** A sale time of an input: exactly one of a date and minutes before the start. */
export interface TicketSaleTimeInput {
  at?: Date | string | null;
  minutesBeforeStart?: number | null;
}

export interface UpdateTicketSaleRulesInput {
  onSale?: boolean | null;
  salesStart?: Date | string | TicketSaleTimeInput | null;
  salesEnd?: Date | string | TicketSaleTimeInput | null;
  maxPerOrder?: number | null;
}

// Dates are stored as dates (as before relative times existed), so they compare like the event start.
const toStoredSaleTime = (value: unknown) => {
  const time = toTicketSaleTime(value);
  if (!time) return undefined;
  if ('minutesBeforeStart' in time) return time;
  const date = new Date(time.at);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

/**
 * The changed sale rules of an input, keyed by rule: omitted rules are left out, null clears one.
 * Returns null when a rule is invalid.
 */
export function normalizeTicketSaleRulesInput(
  input?: UpdateTicketSaleRulesInput | null,
): Record<string, boolean | Date | number | { minutesBeforeStart: number } | null> | null {
  const changes: Record<string, boolean | Date | number | { minutesBeforeStart: number } | null> = {};
  for (const key of TICKET_SALE_RULE_KEYS) {
    const value = input?.[key];
    if (value === undefined) continue;
    if (value === null) {
      changes[key] = null;
    } else if (key === 'onSale') {
      if (typeof value !== 'boolean') return null;
      changes[key] = value;
    } else if (key === 'maxPerOrder') {
      if (!Number.isInteger(value) || (value as number) < 0) return null;
      changes[key] = value as number;
    } else {
      const time = toStoredSaleTime(value);
      if (time === undefined) return null;
      changes[key] = time;
    }
  }
  return changes;
}
