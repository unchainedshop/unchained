import { ProductPricingRowCategory, ProductPricingSheet, type UnchainedCore } from '@unchainedshop/core';
import type { Order, OrderPosition } from '@unchainedshop/core-orders';
import type { Product, ProductVariation, ProductVariationText } from '@unchainedshop/core-products';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import { currencyDecimals, formatAmount, type Price } from '@unchainedshop/utils';
import {
  TicketEventProperty,
  TicketStatus,
  getTicketEventDetails,
  getTicketStatus,
  isTicketEventCancelled,
} from './event-details.ts';
import { buildTicketScanPayload } from './scan-payload.ts';
import { findPerformanceParent } from './production.ts';

type TicketDetailsAPI = Pick<UnchainedCore, 'modules'>;

const toLocale = (locale: Intl.Locale | string) =>
  typeof locale === 'string' ? new Intl.Locale(locale) : locale;

/**
 * The name of the ticket category of an event: the text of the option of the production's
 * `category` variation. Events outside of a production, and categories without a text, return the
 * stored category value.
 */
export async function findTicketCategoryTitle(
  product: Product,
  { modules }: TicketDetailsAPI,
  {
    locale,
    getProxy = () => findPerformanceParent(modules.products, product._id),
    getVariation = (productId) =>
      modules.products.variations.findProductVariationByKey({
        productId,
        key: TicketEventProperty.CATEGORY,
      }),
    getText = (productVariationId, productVariationOptionValue) =>
      modules.products.variations.texts.findLocalizedVariationText({
        productVariationId,
        productVariationOptionValue,
        locale: toLocale(locale),
      }),
  }: {
    locale: Intl.Locale | string;
    getProxy?: () => Promise<Product | null>;
    getVariation?: (productId: string) => Promise<ProductVariation | null>;
    getText?: (
      productVariationId: string,
      productVariationOptionValue: string,
    ) => Promise<ProductVariationText | null | undefined>;
  },
): Promise<string | undefined> {
  const { category } = getTicketEventDetails(product);
  if (!category) return undefined;
  const production = await getProxy();
  if (!production) return category;
  const variation = await getVariation(production._id);
  if (!variation) return category;
  const text = await getText(variation._id, category);
  return text?.title || category;
}

async function findTicketPosition(token: TokenSurrogate, { modules }: TicketDetailsAPI) {
  if (token.orderPositionId) {
    return modules.orders.positions.findOrderPosition({ itemId: token.orderPositionId });
  }
  const orderId = token.meta?.orderId;
  if (typeof orderId !== 'string') return null;
  const positions = (await modules.orders.positions.findOrderPositions({ orderId })).filter(
    ({ productId }) => productId === token.productId,
  );
  return positions.length === 1 ? positions[0] : null;
}

/** The order and order position a ticket was bought with; null without them. */
export async function findTicketPurchase(
  token: TokenSurrogate,
  unchainedAPI: TicketDetailsAPI,
): Promise<{ order: Order; position: OrderPosition } | null> {
  const position = await findTicketPosition(token, unchainedAPI);
  if (!position) return null;
  const order = await unchainedAPI.modules.orders.findOrder({ orderId: position.orderId });
  return order ? { order, position } : null;
}

/** The tickets bought with an order that its buyer still holds, sorted by id. */
export async function findOrderTickets(orderId: string, { modules }: TicketDetailsAPI) {
  const order = await modules.orders.findOrder({ orderId });
  const positions = await modules.orders.positions.findOrderPositions({ orderId });
  if (!order?.userId || !positions.length) return [];
  return modules.warehousing.findTokens(
    { orderPositionId: { $in: positions.map(({ _id }) => _id) }, userId: order.userId },
    { sort: { _id: 1 } },
  );
}

/**
 * Where news about a purchase goes: the contact of its order, also for box-office sales and tickets
 * exported to a wallet, else (tickets without an order) the owner. The locale is the owner's.
 */
export async function findPurchaseRecipient(
  { orderId, userId }: { orderId?: string; userId?: string },
  { modules }: TicketDetailsAPI,
): Promise<{ emailAddress?: string; locale: Intl.Locale }> {
  const user = userId ? await modules.users.findUserById(userId) : null;
  const locale = modules.users.userLocale(user);
  if (orderId) {
    const order = await modules.orders.findOrder({ orderId });
    return { emailAddress: order?.contact?.emailAddress || undefined, locale };
  }
  if (!user) return { locale };
  return {
    emailAddress: user.lastContact?.emailAddress || modules.users.primaryEmail(user)?.address,
    locale,
  };
}

export async function formatCredit(
  { amount, currencyCode, locale }: { amount: number; currencyCode?: string; locale: Intl.Locale },
  { modules }: TicketDetailsAPI,
) {
  if (!currencyCode) {
    const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
    return new Intl.NumberFormat(locale.toString(), digits).format(amount / 100);
  }
  const currency = await modules.currencies.findCurrency({ isoCode: currencyCode });
  return formatAmount({
    amount,
    currencyCode,
    decimals: currencyDecimals(currency?.decimals),
    locale,
  });
}

/** The price of one ticket as it was ordered, before order discounts; null without its order. */
export async function findTicketPrice(
  token: TokenSurrogate,
  unchainedAPI: TicketDetailsAPI,
): Promise<Price | null> {
  const purchase = await findTicketPurchase(token, unchainedAPI);
  if (!purchase?.position.quantity) return null;
  const { order, position } = purchase;
  const pricing = ProductPricingSheet({
    calculation: position.calculation,
    currencyCode: order.currencyCode,
    quantity: position.quantity,
  });
  if (!pricing.isValid()) return null;
  const { amount } = pricing.total({ category: ProductPricingRowCategory.Item, useNetPrice: false });
  return { amount: Math.round(amount / position.quantity), currencyCode: order.currencyCode };
}

/** The serial number of the holder's wallet pass: the ticket id until the ticket changes hands. */
export const getPassSerialNumber = (token: Pick<TokenSurrogate, '_id' | 'ownershipVersion'>) =>
  token.ownershipVersion ? `${token._id}-${token.ownershipVersion}` : token._id;

export interface TicketDetailsOptions {
  /** Language of the texts, e.g. 'de' */
  locale: Intl.Locale | string;
  /** Where the QR code points to, e.g. the ticket page of the storefront: https://shop.example.com/tickets */
  scanBaseUrl: string;
}

/**
 * Everything a ticket shows (PDF, Apple Wallet, Google Wallet, e-mail), with the QR payload the
 * Gate Control scanner reads. Rendering stays with the project.
 */
export async function getTicketDetails(
  token: TokenSurrogate,
  unchainedAPI: TicketDetailsAPI,
  { locale, scanBaseUrl }: TicketDetailsOptions,
) {
  const { modules } = unchainedAPI;
  const product = await modules.products.findProduct({ productId: token.productId });
  if (!product) throw new Error(`Event ${token.productId} of ticket ${token._id} not found`);
  const texts = await modules.products.texts.findLocalizedText({
    productId: product._id,
    locale: toLocale(locale),
  });
  const accessKey = await modules.warehousing.buildAccessKeyFromToken(token);
  const attendeeName = token.meta?.attendeeName;

  return {
    token,
    product,
    title: texts?.title || product._id,
    subtitle: texts?.subtitle || undefined,
    description: texts?.description || undefined,
    // startsAt, endsAt, doorsOpenAt, location, category (only valid values)
    event: getTicketEventDetails(product),
    categoryTitle: await findTicketCategoryTitle(product, unchainedAPI, { locale }),
    price: await findTicketPrice(token, unchainedAPI),
    // VALID, REDEEMED or CANCELLED; a cancelled event cancels all its tickets
    status: isTicketEventCancelled(product) ? TicketStatus.CANCELLED : getTicketStatus(token),
    attendeeName:
      typeof attendeeName === 'string' && attendeeName.trim() ? attendeeName.trim() : undefined,
    serialNumber: token.tokenSerialNumber,
    passSerialNumber: getPassSerialNumber(token),
    accessKey,
    scanPayload: buildTicketScanPayload({ tokenId: token._id, accessKey }, { baseUrl: scanBaseUrl }),
  };
}

export type TicketDetails = Awaited<ReturnType<typeof getTicketDetails>>;

/** What the event of a ticket contributes to its renders: the date, its production and category texts. */
export async function getTicketEventFingerprint(productId: string, { modules }: TicketDetailsAPI) {
  const product = await modules.products.findProduct({ productId });
  if (!product) return null;
  const production = await findPerformanceParent(modules.products, product._id);
  const { category } = getTicketEventDetails(product);
  const variation =
    production && category
      ? await modules.products.variations.findProductVariationByKey({
          productId: production._id,
          key: TicketEventProperty.CATEGORY,
        })
      : null;
  const categoryTexts = variation
    ? await modules.products.variations.texts.findVariationTexts(
        { productVariationId: variation._id, productVariationOptionValue: category },
        { sort: { locale: 1 }, projection: { _id: 0, locale: 1, title: 1, subtitle: 1 } },
      )
    : [];
  return [product.updated, production?._id, production?.updated, categoryTexts];
}

/**
 * Changes whenever what getTicketDetails shows of a ticket changes, without rendering: the ticket,
 * its access key, its event and category. The price is left out, it is fixed once ordered.
 */
export async function getTicketFingerprint(
  token: TokenSurrogate,
  unchainedAPI: TicketDetailsAPI,
  eventFingerprint = getTicketEventFingerprint(token.productId, unchainedAPI),
) {
  const accessKey = await unchainedAPI.modules.warehousing.buildAccessKeyFromToken(token);
  return [token, accessKey, await eventFingerprint];
}
