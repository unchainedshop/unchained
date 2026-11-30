import type { Product } from '@unchainedshop/core-products';
import { isTicketProduction } from '../../../production.ts';

export const ConfigurableProduct = {
  // The ticketing values of a production are resolved from the product by the TicketProduction fields.
  ticketProduction(product: Product): Product | null {
    return isTicketProduction(product) ? product : null;
  },
};
