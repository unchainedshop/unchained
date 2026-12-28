import { SortDirection, type SortOption } from '@unchainedshop/utils';
import { generateDbFilterById, buildSortOptions, mongodb } from '@unchainedshop/mongodb';
import buildFindSelector from './buildFindSelector.ts';
import { type Order, type OrderQuery } from '../db/OrdersCollection.ts';
import type { OrderPaymentsModule } from './configureOrderPaymentsModule.ts';
import type { OrderDeliveriesModule } from './configureOrderDeliveriesModule.ts';

export interface OrderReport {
  newCount: number;
  checkoutCount: number;
  rejectCount: number;
  confirmCount: number;
  fulfillCount: number;
}

export interface TopCustomerRecord {
  userId: string;
  currencyCode: string;
  totalSpent: number;
  orderCount: number;
  lastOrderDate: Date;
  averageOrderValue: number;
}
export interface OrderStatisticsRecord {
  date: string;
  count: number;
  total: {
    amount: number;
    currencyCode: string;
  };
}

export interface DateRange {
  start?: string;
  end?: string;
}

export type StatisticsDateField = 'created' | 'ordered' | 'rejected' | 'confirmed' | 'fulfilled';

function buildDateMatch(dateField: string, dateRange?: DateRange) {
  if (!dateRange?.start && !dateRange?.end) return { [dateField]: { $exists: true } };

  const rangeMatch: Record<string, any> = {};
  if (dateRange?.start) rangeMatch.$gte = new Date(dateRange.start);
  if (dateRange?.end) rangeMatch.$lte = new Date(dateRange.end);

  return { [dateField]: rangeMatch };
}
export interface OrderAggregateParams {
  match?: Record<string, any>;
  matchAfterGroup?: Record<string, any>;
  project?: Record<string, any>;
  group?: Record<string, any>;
  sort?: Record<string, number>;
  limit?: number;
  addFields?: Record<string, any>;
  pipeline?: any[];
}

export const configureOrdersModuleQueries = ({
  Orders,
  payments,
  deliveries,
}: {
  Orders: mongodb.Collection<Order>;
  payments: OrderPaymentsModule;
  deliveries: OrderDeliveriesModule;
}) => {
  const findSelector = async ({
    paymentProviderIds,
    paymentStatus,
    deliveryProviderIds,
    deliveryStatus,
    ...query
  }: OrderQuery) => {
    const selector = buildFindSelector(query);
    const [orderPayments, orderDeliveries] = await Promise.all([
      paymentProviderIds?.length || paymentStatus?.length
        ? payments.findOrderPayments(
            { orderPaymentIds: query.paymentIds, paymentProviderIds, status: paymentStatus },
            { projection: { _id: 1 } },
          )
        : null,
      deliveryProviderIds?.length || deliveryStatus?.length
        ? deliveries.findDeliveries(
            { orderDeliveryIds: query.deliveryIds, deliveryProviderIds, status: deliveryStatus },
            { projection: { _id: 1 } },
          )
        : null,
    ]);
    if (orderPayments) selector.paymentId = { $in: orderPayments.map(({ _id }) => _id) };
    if (orderDeliveries) selector.deliveryId = { $in: orderDeliveries.map(({ _id }) => _id) };
    return selector;
  };

  return {
    isCart: (order: Order) => {
      return order.status === null;
    },

    cart: async ({
      orderNumber,
      countryCode,
      userId,
    }: {
      countryCode?: string;
      orderNumber?: string;
      userId: string;
    }) => {
      const selector: mongodb.Filter<Order> = {
        countryCode,
        status: { $eq: null },
        userId,
      };

      if (orderNumber) {
        selector.orderNumber = orderNumber;
      }

      const options: mongodb.FindOptions = {
        // `_id` is a stable secondary key so cart selection is deterministic when
        // several open carts share the same `updated` timestamp (e.g. seeded test
        // fixtures) instead of falling to Mongo's undefined tie-break order.
        sort: {
          updated: -1,
          _id: -1,
        },
      };
      return Orders.findOne(selector, options);
    },

    // Batched lookup of open carts (status === null) for the given users, most
    // recently updated first. Backs the API cartLoader; per-key country/order
    // matching is applied in the loader to mirror `cart`'s selection.
    findCarts: async (
      { userIds }: { userIds: string[] },
      options?: mongodb.FindOptions,
    ): Promise<Order[]> => {
      return Orders.find(
        { status: { $eq: null }, userId: { $in: userIds } },
        // `_id` gives a stable tie-break so the loader mirrors `cart`'s deterministic
        // selection when multiple open carts share the same `updated` timestamp.
        { sort: { updated: -1, _id: -1 }, ...options },
      ).toArray();
    },

    count: async (query: OrderQuery): Promise<number> => {
      const orderCount = await Orders.countDocuments(await findSelector(query));
      return orderCount;
    },
    findOrder: async (
      {
        orderId,
        orderNumber,
      }: {
        orderId?: string;
        orderNumber?: string;
      },
      options?: mongodb.FindOptions,
    ) => {
      const selector = orderId ? generateDbFilterById(orderId) : { orderNumber };
      return Orders.findOne(selector, options);
    },

    // Distinct user ids referenced by open carts. Used to detect dead carts whose
    // owner no longer exists. Bounded by the number of carts (same 16MB distinct
    // ceiling caveat as findCartIdsToInvalidate).
    findCartUserIds: async (): Promise<string[]> => {
      return Orders.distinct('userId', { status: { $eq: null } });
    },

    findCartIdsToInvalidate: async (maxAgeDays = 30): Promise<string[]> => {
      const ONE_DAY_IN_MILLISECONDS = 86400000;

      const minValidDate = new Date(new Date().getTime() - maxAgeDays * ONE_DAY_IN_MILLISECONDS);

      // Only the ids are needed: updateCalculation re-fetches each order by id.
      return Orders.distinct('_id', {
        status: { $eq: null },
        updated: { $gte: minValidDate },
      });
    },

    findOrders: async (
      {
        limit,
        offset,
        queryString,
        sort,
        ...query
      }: OrderQuery & {
        limit?: number;
        offset?: number;
        sort?: SortOption[];
      },
      options?: mongodb.FindOptions,
    ): Promise<Order[]> => {
      const defaultSortOption: SortOption[] = [{ key: 'created', value: SortDirection.DESC }];
      const findOptions: mongodb.FindOptions = {
        ...options,
        skip: options?.skip ?? offset,
        limit: options?.limit ?? limit,
        sort: options?.sort ?? buildSortOptions(sort || defaultSortOption),
      };
      const selector = await findSelector({ queryString, ...query });

      if (queryString) {
        return Orders.find(selector, {
          ...findOptions,
          projection: { score: { $meta: 'textScore' } },
          sort: { score: { $meta: 'textScore' } },
        }).toArray();
      }

      return Orders.find(selector, findOptions).toArray();
    },
    orderExists: async ({ orderId }: { orderId: string }): Promise<boolean> => {
      const orderCount = await Orders.countDocuments(generateDbFilterById(orderId), {
        limit: 1,
      });
      return !!orderCount;
    },
    aggregateOrders: async ({
      match,
      project,
      group,
      sort,
      limit,
      addFields,
      pipeline,
    }: OrderAggregateParams): Promise<mongodb.Document[]> => {
      const stages: mongodb.Document[] = [];
      if (pipeline?.length) {
        return await Orders.aggregate(pipeline).toArray();
      }

      if (match) stages.push({ $match: match });
      if (project) stages.push({ $project: project });
      if (group) stages.push({ $group: group });
      if (addFields) stages.push({ $addFields: addFields });
      if (sort) stages.push({ $sort: sort });
      if (typeof limit === 'number') stages.push({ $limit: limit });

      return Orders.aggregate(stages, { allowDiskUse: true }).toArray();
    },

    // Statistics methods
    statistics: {
      async countByDateField(
        dateField: StatisticsDateField,
        dateRange?: DateRange,
        options?: { includeCarts?: boolean },
      ): Promise<number> {
        const match: mongodb.BSON.Document = buildDateMatch(dateField, dateRange);

        if (options?.includeCarts) {
          match.status = null;
          match.orderNumber = null;
        }

        const pipeline: mongodb.BSON.Document[] = [{ $match: match }, { $count: 'count' }];
        const result = await Orders.aggregate(pipeline).toArray();
        return result[0]?.count ?? 0;
      },

      async aggregateByDateField(
        dateField: StatisticsDateField,
        dateRange?: DateRange,
        options?: { includeCarts?: boolean },
      ): Promise<OrderStatisticsRecord[]> {
        const match: mongodb.BSON.Document = buildDateMatch(dateField, dateRange);

        if (options?.includeCarts) {
          match.status = null;
          match.orderNumber = null;
        }

        const pipeline: mongodb.BSON.Document[] = [
          { $match: match },
          {
            $addFields: {
              orderTotal: {
                $reduce: {
                  input: { $ifNull: ['$calculation', []] },
                  initialValue: 0,
                  in: { $add: ['$$value', { $ifNull: ['$$this.amount', 0] }] },
                },
              },
            },
          },
          {
            $group: {
              _id: {
                date: { $dateToString: { format: '%Y-%m-%d', date: `$${dateField}` } },
                currency: '$currencyCode',
              },
              totalAmount: { $sum: '$orderTotal' },
              count: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              date: '$_id.date',
              total: { amount: '$totalAmount', currencyCode: '$_id.currency' },
              count: 1,
            },
          },
          { $sort: { date: 1 } },
        ];

        return Orders.aggregate(pipeline).toArray() as Promise<OrderStatisticsRecord[]>;
      },

      async getTopCustomers(
        orderIds: string[],
        options?: { limit?: number },
      ): Promise<TopCustomerRecord[]> {
        const limit = options?.limit || 10;

        const pipeline: mongodb.BSON.Document[] = [
          { $match: { _id: { $in: orderIds } } },
          {
            $project: {
              userId: 1,
              created: 1,
              currencyCode: 1,
              itemAmount: {
                $reduce: {
                  input: {
                    $filter: {
                      input: { $ifNull: ['$calculation', []] },
                      as: 'c',
                      cond: {
                        $or: [
                          { $eq: ['$$c.category', 'ITEMS'] },
                          {
                            $and: [
                              { $eq: ['$$c.category', 'TAXES'] },
                              { $eq: ['$$c.baseCategory', 'ITEMS'] },
                            ],
                          },
                        ],
                      },
                    },
                  },
                  initialValue: 0,
                  in: { $add: ['$$value', { $ifNull: ['$$this.amount', 0] }] },
                },
              },
            },
          },
          {
            $group: {
              _id: { userId: '$userId', currencyCode: '$currencyCode' },
              totalSpent: { $sum: '$itemAmount' },
              orderCount: { $sum: 1 },
              lastOrderDate: { $max: '$created' },
            },
          },
          { $match: { totalSpent: { $gt: 0 } } },
          {
            $addFields: {
              averageOrderValue: {
                $cond: [{ $eq: ['$orderCount', 0] }, 0, { $divide: ['$totalSpent', '$orderCount'] }],
              },
              currencyCode: '$_id.currencyCode',
              userId: '$_id.userId',
            },
          },
          { $sort: { totalSpent: -1 } },
          { $limit: limit },
          {
            $project: {
              _id: 0,
              userId: 1,
              currencyCode: 1,
              totalSpent: 1,
              orderCount: 1,
              lastOrderDate: 1,
              averageOrderValue: 1,
            },
          },
        ];

        return Orders.aggregate(pipeline, { allowDiskUse: true }).toArray() as Promise<
          TopCustomerRecord[]
        >;
      },
    },
  };
};

export type OrderQueries = ReturnType<typeof configureOrdersModuleQueries>;
