import { acl, roles, type Context } from '@unchainedshop/api';
import type { Product } from '@unchainedshop/core-products';
import {
  TicketEventProperty,
  getTicketEventDetails,
  isTicketEventCancelled,
} from '../../../event-details.ts';
import { findTicketCategoryTitle } from '../../../ticket-details.ts';
import { isTicketProduction } from '../../../production.ts';
import type { TicketingAPI, TicketingContext } from '../../../index.ts';
import {
  getDefaultTicketSaleRules,
  readTicketSaleRules,
  resolveTicketSaleTime,
} from '../../../sale-rules.ts';

const { checkTypeResolver } = acl;

const toDate = (value: unknown) => {
  if (!(value instanceof Date) && typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getProduction = async (product: Product, { loaders }: Context) => {
  const parents = await loaders.productProxiesLoader.load({ productId: product._id });
  return (
    parents.find(
      (parent) =>
        isTicketProduction(parent) &&
        parent.proxy?.assignments?.some((assignment) => assignment.productId === product._id),
    ) ?? null
  );
};

const eventSaleRules = (product: Product, context: Context) =>
  getDefaultTicketSaleRules({ product, getProxy: () => getProduction(product, context) });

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
  ownSaleRules: (product: Product) => readTicketSaleRules(product.meta),
  saleRules: (product: Product, _params: never, context: Context) => eventSaleRules(product, context),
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
  available: (product: Product, _params: never, { modules }: Context) =>
    isTicketEventCancelled(product)
      ? 0
      : modules.warehousing.countAvailableTokens({
          productId: product._id,
          supply: product.tokenization?.supply,
        }),
  soldTickets: checkTypeResolver(
    roles.actions.viewTokens,
    (product: Product, _params: never, { modules }: TicketingAPI) =>
      modules.passes.countIssuedTickets(product._id, { skipCancelled: true }),
  ),
  async attendees(product: Product, _params: never, context: Context) {
    if (!(await context.roles!.userHasPermission(context, 'viewTokens', [product, {}]))) return null;
    return context.modules.warehousing.findTokens({ productId: product._id });
  },
  async admissions(product: Product, _params: never, context: TicketingContext) {
    if (!(await context.roles!.userHasPermission(context, 'viewTokens', [product, {}]))) return null;
    return context.modules.passes.ticketAdmissions(product._id);
  },
};
