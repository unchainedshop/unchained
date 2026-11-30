import type { Context } from '@unchainedshop/api';
import { roles } from '@unchainedshop/api';
import { ProductStatus, ProductType, type Product } from '@unchainedshop/core-products';
import { getTicketEventStart } from '../event-details.ts';
import { isTicketProduction, TICKET_PRODUCTION_TAG } from '../production.ts';

export const ticketingActions = [
  'scanTicket',
  'gateControl',
  'cancelTicket',
  'sellAtBoxOffice',
  'viewTicketSalesReport',
  'viewTicketProductions',
  'updateTicketPerformance',
  'publishTicketProduction',
  'unpublishTicketProduction',
];

/**
 * Narrows the ticket events a non-admin with ticketing access may work with (organizer scope).
 * It can only take access away, never grant it, and is never asked for administrators.
 */
export type CanAccessTicketEvent = (event: Product, context: Context) => boolean | Promise<boolean>;

export interface TicketingRolesOptions {
  /**
   * Restricts which ticket events non-admins see in Gate Control and the event lists, may look
   * tickets up in, redeem, cancel and edit. Project roles that grant viewTokens, viewToken or
   * updateToken themselves are not narrowed by it.
   */
  canAccessEvent?: CanAccessTicketEvent;
}

export interface TicketingAccess {
  /** Product managers may work with draft events, gate operators only with active ones. */
  includeDrafts: boolean;
}

export function isTicketEvent(product?: Product | null): product is Product {
  return product?.type === ProductType.TOKENIZED_PRODUCT;
}

export function isActiveTicketEvent(product?: Product | null): product is Product {
  return isTicketEvent(product) && product.status === ProductStatus.ACTIVE;
}

const isAuthenticated = (context: Context | null) =>
  Boolean(context?.userId && context.user && !context.user.guest);

/** A counter sale must be allowed for every distinct product in the order. */
export function createBoxOfficeSaleRule(canAccessEvent: CanAccessTicketEvent) {
  return async (_root: unknown, params: { orderId?: string } | undefined, context: Context | null) => {
    if (context === null) return true;
    if (!isAuthenticated(context) || !params?.orderId) return false;
    const { orders, products } = context.modules;
    const positions = await orders.positions.findOrderPositions({ orderId: params.orderId });
    const productIds = [...new Set(positions.map((position) => position.productId))];
    if (!productIds.length) return true;
    const events = await products.findProducts({
      productIds,
      type: ProductType.TOKENIZED_PRODUCT,
      sort: [],
    });
    if (events.length !== productIds.length) return false;
    for (const event of events) {
      if (!(await canAccessEvent(event, context))) return false;
    }
    return true;
  };
}

/** The roles package itself treats the role named admin as the administrator. */
export const isAdministrator = (context: Context | null) =>
  Boolean(context?.user?.roles?.includes('admin'));

// Role rules run once per resolved field and event lists check viewTokens for every event,
// so the viewer's access is derived once per request.
const accessByRequest = new WeakMap<Context, Promise<TicketingAccess | null>>();

/** The ticket events the current user may work with, or null for customers, guests and anonymous requests. */
export function resolveTicketingAccess(context: Context | null): Promise<TicketingAccess | null> {
  if (!isAuthenticated(context)) return Promise.resolve(null);
  if (!accessByRequest.has(context!)) {
    const allowed = (action: string) =>
      context!.roles?.userHasPermission(context!, action, [undefined, {}]);
    accessByRequest.set(
      context!,
      (async () => {
        if (await allowed('manageProducts')) return { includeDrafts: true };
        if (await allowed('scanTicket')) return { includeDrafts: false };
        return null;
      })(),
    );
  }
  return accessByRequest.get(context!)!;
}

// The scope belongs to one roles instance (keyed by its __all__ role, which holds the ticketing
// rules), so the resolvers of a platform apply exactly the predicates its roles were built with.
const eventScopes = new WeakMap<object, Set<CanAccessTicketEvent>>();
const rulesRegistered = new WeakSet<object>();
const scopeByRequest = new WeakMap<Context, Map<string, Promise<boolean>>>();
const scopeOfConfigurator = new WeakMap<object, CanAccessTicketEvent | undefined>();

const getEventScopes = (context: Context | null) => {
  const allRole = context?.roles?.allRole;
  return allRole ? eventScopes.get(allRole) : undefined;
};

/** Whether the viewer's event lists and lookups have to be narrowed by an organizer scope. */
export function hasTicketEventScope(context: Context | null): boolean {
  return Boolean(getEventScopes(context)?.size) && !isAdministrator(context);
}

/**
 * Whether the organizer scope lets the viewer work with this event. True without a scope and for
 * administrators; false for a missing event when a scope applies. Evaluated once per request, event
 * and tags.
 */
export async function isTicketEventInScope(
  event: Product | null | undefined,
  context: Context | null,
): Promise<boolean> {
  if (!hasTicketEventScope(context)) return true;
  if (!event?._id) return false;
  if (!scopeByRequest.has(context!)) scopeByRequest.set(context!, new Map());
  const decisions = scopeByRequest.get(context!)!;
  const key = JSON.stringify([event._id, event.tags]);
  if (!decisions.has(key)) {
    decisions.set(
      key,
      (async () => {
        for (const canAccessEvent of getEventScopes(context)!) {
          if (!(await canAccessEvent(event, context!))) return false;
        }
        return true;
      })(),
    );
  }
  return decisions.get(key)!;
}

interface TicketScopeParams {
  productionId?: string;
  productId?: string;
  tokenId?: string;
  tokenIds?: string[];
  production?: { tags?: string[] | null };
}

// The ticket events and productions the arguments name, a production with the tags it gets.
async function findScopeTargets(
  { modules }: Context,
  { productionId, productId, tokenId, tokenIds = [], production }: TicketScopeParams,
) {
  const ticketIds = [tokenId, ...tokenIds].filter(Boolean);
  const tickets = ticketIds.length
    ? await modules.warehousing.findTokens({ _id: { $in: ticketIds } }, { projection: { productId: 1 } })
    : [];
  const productIds = [
    ...new Set([productionId, productId, ...tickets.map((ticket) => ticket.productId)]),
  ].filter(Boolean) as string[];
  const named = productIds.length
    ? await modules.products.findProducts({ productIds, includeDeleted: true, sort: [] })
    : [];
  const targets = named.filter((product) => isTicketEvent(product) || isTicketProduction(product));
  if (!production?.tags) return targets;
  const stored = targets.find(({ _id }) => _id === productionId);
  const tags = [TICKET_PRODUCTION_TAG, ...production.tags];
  return [
    ...targets,
    stored
      ? { ...stored, tags }
      : ({
          _id: `new-ticket-production-${crypto.randomUUID()}`,
          type: ProductType.CONFIGURABLE_PRODUCT,
          tags,
        } as Product),
  ];
}

/**
 * The organizer scope as an allow rule: grant manageProducts, cancelTicket, scanTicket or the
 * production actions with it to keep a role to the ticket events and productions of its scope.
 */
export async function inTicketEventScope(
  _root: unknown,
  params: TicketScopeParams | undefined,
  context: Context | null,
): Promise<boolean> {
  if (context === null) return true;
  if (!isAuthenticated(context)) return false;
  if (!hasTicketEventScope(context)) return true;
  for (const target of await findScopeTargets(context, params ?? {})) {
    if (!(await isTicketEventInScope(target, context))) return false;
  }
  return true;
}

/**
 * Whether the viewer may see this ticket event and its tickets through ticketing: gate staff the
 * active events, product managers drafts as well, both limited by the organizer scope.
 */
export async function canWorkWithTicketEvent(
  event: Product | null | undefined,
  context: Context | null,
): Promise<boolean> {
  if (!isTicketEvent(event)) return false;
  const access = await resolveTicketingAccess(context);
  if (!access) return false;
  if (!access.includeDrafts && !isActiveTicketEvent(event)) return false;
  return isTicketEventInScope(event, context);
}

/**
 * The gate period of an event for the contact of its ticket holders: from 24 hours before its start
 * until 12 hours after. It covers the events of the day in every time zone and late admission.
 */
export const GATE_CONTACT_HOURS_BEFORE_START = 24;
export const GATE_CONTACT_HOURS_AFTER_START = 12;

const HOUR = 60 * 60 * 1000;

const isInGatePeriod = (event: Product, now = Date.now()) => {
  const start = getTicketEventStart(event);
  if (!start || Number.isNaN(start.getTime())) return false;
  return (
    start.getTime() >= now - GATE_CONTACT_HOURS_AFTER_START * HOUR &&
    start.getTime() <= now + GATE_CONTACT_HOURS_BEFORE_START * HOUR
  );
};

const holderDecisionsByRequest = new WeakMap<Context, Map<string, Promise<boolean>>>();

/**
 * Whether the viewer may see the e-mail and phone of a user at the gate: the user holds a ticket
 * of an event in its gate period that the viewer may work with (organizer scope included).
 */
export async function isGateTicketHolder(
  user: { _id?: string } | null | undefined,
  context: Context | null,
): Promise<boolean> {
  if (!user?._id || !context || !isAuthenticated(context)) return false;
  if (!holderDecisionsByRequest.has(context)) holderDecisionsByRequest.set(context, new Map());
  const decisions = holderDecisionsByRequest.get(context)!;
  if (!decisions.has(user._id)) {
    decisions.set(
      user._id,
      (async () => {
        const tokens = await context.modules.warehousing.findTokens(
          { userId: user._id },
          { projection: { productId: 1 } },
        );
        for (const productId of new Set(tokens.map((token) => token.productId))) {
          const event = await context.modules.products.findProduct({ productId });
          if (event && isInGatePeriod(event) && (await canWorkWithTicketEvent(event, context))) {
            return true;
          }
        }
        return false;
      })(),
    );
  }
  return decisions.get(user._id)!;
}

// gateControl is checked without a root for menus and lists, and with the event for one event.
const isEventRoot = (root: unknown): root is Product =>
  Boolean(root && typeof root === 'object' && '_id' in root);

/**
 * Builds the `ticketing` role configurator for rolesOptions.additionalRoles. The role grants
 * scanTicket; the rules for Gate Control and an event's tickets are added to the ALL role once per
 * roles instance, so the configurator may be used for several roles.
 */
export function createTicketingRoles({ canAccessEvent }: TicketingRolesOptions = {}) {
  const configure = (role: any, actions: Record<string, string>) => {
    const { allRoles } = roles;

    // Assign this role to gate operators. Administrators receive all registered actions.
    // User.allowedActions evaluates role rules with a null context to enumerate capabilities.
    role.allow(actions.scanTicket, inTicketEventScope);
    // Box office staff sell tickets on their own account, paid at the counter (box office payment
    // provider). The sales report stays with administrators unless a project role grants it.
    role.allow(
      actions.sellAtBoxOffice,
      canAccessEvent
        ? createBoxOfficeSaleRule(canAccessEvent)
        : (_root: never, _params: never, context: Context | null) =>
            context === null || isAuthenticated(context),
    );
    // E-mail and phone of the holders of tickets of the gate period, not the other private data.
    role.allow(
      actions.viewUserContactInfos,
      (user: { _id?: string } | undefined, _params: never, context: Context | null) =>
        context === null || isGateTicketHolder(user, context),
    );

    const allRole = allRoles.ALL;
    if (canAccessEvent) {
      if (!eventScopes.has(allRole)) eventScopes.set(allRole, new Set());
      eventScopes.get(allRole)!.add(canAccessEvent);
    }
    if (rulesRegistered.has(allRole)) return;
    rulesRegistered.add(allRole);

    allRole.allow(
      actions.gateControl,
      async (
        event: unknown,
        params: { productId?: string | null; productIds?: string[] } | undefined,
        context: Context,
      ) => {
        if (isEventRoot(event)) return canWorkWithTicketEvent(event, context);
        const productIds = [
          ...new Set([params?.productId, ...(params?.productIds ?? [])].filter(Boolean)),
        ] as string[];
        if (!productIds.length) return Boolean(await resolveTicketingAccess(context));
        const events = await context.modules.products.findProducts({
          productIds,
          includeDrafts: true,
          sort: [],
        });
        if (events.length !== productIds.length) return false;
        const allowed = await Promise.all(
          events.map((product) => canWorkWithTicketEvent(product, context)),
        );
        return allowed.every(Boolean);
      },
    );
    // Gate staff and event managers see an event's tickets. Token.user then only exposes the
    // ticket holder's public profile (viewUserPublicInfos); private fields stay admin-only.
    allRole.allow(
      actions.viewTokens,
      async (product: Product | undefined, _params: never, context: Context) =>
        canWorkWithTicketEvent(product, context),
    );
  };
  scopeOfConfigurator.set(configure, canAccessEvent);
  return configure;
}

/** Whether a role configurator was built by createTicketingRoles with exactly this scope. */
export function isTicketingRolesWithScope(
  configure: unknown,
  canAccessEvent: CanAccessTicketEvent | undefined,
): boolean {
  return (
    typeof configure === 'function' &&
    scopeOfConfigurator.has(configure) &&
    scopeOfConfigurator.get(configure) === canAccessEvent
  );
}

/** The `ticketing` role without an organizer scope. */
export const configureTicketingRoles = createTicketingRoles();
