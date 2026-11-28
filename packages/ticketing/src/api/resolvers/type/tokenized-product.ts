import type { Context } from '@unchainedshop/api';
import { ProductStatus, type Product } from '@unchainedshop/core-products';
import {
  TicketEventProperty,
  getTicketEventDetails,
  isTicketEventCancelled,
} from '../../../event-details.ts';
import { findTicketCategoryTitle } from '../../../ticket-details.ts';
import { isTicketProduction } from '../../../production.ts';
import { isTicketEventInScope } from '../../roles.ts';
import type { TicketingAPI } from '../../../index.ts';
import {
  getDefaultTicketSaleRules,
  readTicketSaleRules,
  resolveTicketSaleTime,
  toTicketSaleTime,
  type TicketSaleRules,
  type TicketSaleTime,
} from '../../../sale-rules.ts';

const toDate = (value: unknown) => {
  if (!(value instanceof Date) && typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// The DateTime scalar cannot serialize unparsable dates, they are returned as null.
const toSaleTimeOutput = (value?: TicketSaleTime | null) => {
  const time = toTicketSaleTime(value);
  if (!time) return null;
  if ('minutesBeforeStart' in time) return { at: null, minutesBeforeStart: time.minutesBeforeStart };
  const at = toDate(time.at);
  return at && { at, minutesBeforeStart: null };
};

export const toSaleRulesOutput = ({ onSale, salesStart, salesEnd, maxPerOrder }: TicketSaleRules) => ({
  onSale: onSale ?? null,
  salesStart: toSaleTimeOutput(salesStart),
  salesEnd: toSaleTimeOutput(salesEnd),
  maxPerOrder: maxPerOrder ?? null,
});

const getProduction = async (product: Product, context: Context) => {
  const proxies = await context.loaders.productProxiesLoader.load({ productId: product._id });
  for (const proxy of proxies) {
    if (!isTicketProduction(proxy)) continue;
    if (!proxy.proxy?.assignments?.some((assignment) => assignment.productId === product._id)) continue;
    if (proxy.status === ProductStatus.ACTIVE) return proxy;
    if (
      (await context.roles!.userHasPermission(context, 'viewTicketProductions', [
        proxy,
        { productionId: proxy._id, productId: proxy._id },
      ])) &&
      (await isTicketEventInScope(proxy, context))
    ) {
      return proxy;
    }
  }
  return null;
};

const eventSaleRules = (product: Product, context: Context) =>
  getDefaultTicketSaleRules({ product, getProxy: () => getProduction(product, context) });

export const TokenizedProduct = {
  // The ticketing values of the event are resolved from the product by the TicketEvent fields.
  event(product: Product): Product {
    return product;
  },
};

// getTicketEventDetails only returns valid dates, which the DateTime scalar can serialize.
export const TicketEvent = {
  startsAt: (product: Product) => getTicketEventDetails(product).startsAt ?? null,
  endsAt: (product: Product) => getTicketEventDetails(product).endsAt ?? null,
  doorsOpenAt: (product: Product) => getTicketEventDetails(product).doorsOpenAt ?? null,
  location: (product: Product) => getTicketEventDetails(product).location ?? null,
  durationMinutes: (product: Product) => getTicketEventDetails(product).durationMinutes ?? null,
  doorsOpenMinutesBefore: (product: Product) =>
    getTicketEventDetails(product).doorsOpenMinutesBefore ?? null,
  category: (product: Product) => getTicketEventDetails(product).category ?? null,
  async categoryTitle(product: Product, { forceLocale }: { forceLocale?: string }, context: Context) {
    const locale = forceLocale ? new Intl.Locale(forceLocale) : context.locale;
    const title = await findTicketCategoryTitle(product, context, {
      locale,
      getProxy: () => getProduction(product, context),
      getVariation: (productId) =>
        context.loaders.productVariationByKeyLoader.load({
          productId,
          key: TicketEventProperty.CATEGORY,
        }),
      getText: (productVariationId, productVariationOptionValue) =>
        context.loaders.productVariationTextLoader.load({
          productVariationId,
          productVariationOptionValue,
          locale,
        }),
    });
    return title ?? null;
  },
  isCanceled: (product: Product) => isTicketEventCancelled(product),
  cancelledDate: (product: Product) =>
    isTicketEventCancelled(product) ? toDate(product.meta?.cancelledDate) : null,
  ownSaleRules: (product: Product) => toSaleRulesOutput(readTicketSaleRules(product.meta)),
  async saleRules(product: Product, _params: never, context: Context) {
    return toSaleRulesOutput(await eventSaleRules(product, context));
  },
  async salesStartsAt(product: Product, _params: never, context: Context) {
    return toDate(resolveTicketSaleTime((await eventSaleRules(product, context)).salesStart, product));
  },
  async salesEndsAt(product: Product, _params: never, context: Context) {
    return toDate(resolveTicketSaleTime((await eventSaleRules(product, context)).salesEnd, product));
  },
  overridden: (product: Product): string[] =>
    Array.isArray(product.meta?.overridden) ? product.meta.overridden : [],
  productionId: async (product: Product, _params: never, context: Context) =>
    (await getProduction(product, context))?._id ?? null,
  available: (
    product: Product,
    _params: never,
    context: Context & Partial<Pick<TicketingAPI, 'modules'>>,
  ) => context.modules?.passes?.countAvailableTickets(product) ?? null,
};
