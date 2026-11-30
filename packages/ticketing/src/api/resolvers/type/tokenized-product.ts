import type { Product } from '@unchainedshop/core-products';

export const TokenizedProduct = {
  // The ticketing values of the event are resolved from the product by the TicketEvent fields.
  event(product: Product): Product {
    return product;
  },
};
