import {
  toTicketSaleTime,
  type TicketSaleRules as SaleRules,
  type TicketSaleTime,
} from '../../../sale-rules.ts';

const resolveSaleTime = (value?: TicketSaleTime | null) => {
  const time = toTicketSaleTime(value);
  if (!time || 'minutesBeforeStart' in time) return time;
  const at = new Date(time.at);
  return Number.isNaN(at.getTime()) ? null : { at };
};

export const TicketSaleRules = {
  salesStart: (rules: SaleRules) => resolveSaleTime(rules.salesStart),
  salesEnd: (rules: SaleRules) => resolveSaleTime(rules.salesEnd),
};
