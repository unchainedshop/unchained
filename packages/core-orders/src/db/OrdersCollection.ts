import {
  mongodb,
  buildDbIndexes,
  type Address,
  type Contact,
  type LogFields,
  type TimestampFields,
} from '@unchainedshop/mongodb';
import type { DateFilterInput } from '@unchainedshop/utils';
import type { OrderDeliveryStatus } from './OrderDeliveriesCollection.ts';
import type { OrderPaymentStatus } from './OrderPaymentsCollection.ts';

// NOTE: Renamed from FULLFILLED to FULFILLED in v5.0.0
// Migration for status: db.orders.updateMany({ status: 'FULLFILLED' }, { $set: { status: 'FULFILLED' } })
// Migration for field: db.orders.updateMany({ fullfilled: { $exists: true } }, { $rename: { fullfilled: 'fulfilled' } })
export const OrderStatus = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  FULFILLED: 'FULFILLED',
  REJECTED: 'REJECTED',
} as const;

export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export type Order = {
  _id: string;
  // Set by modules.orders.anonymize, the date of the first anonymization
  anonymized?: Date;
  billingAddress?: Address;
  calculation: any[];
  confirmed?: Date;
  rejected?: Date;
  contact?: Contact;
  context?: any;
  countryCode: string;
  currencyCode: string;
  deliveryId?: string;
  fulfilled?: Date;
  ordered?: Date;
  orderNumber?: string;
  originEnrollmentId?: string;
  paymentId?: string;
  status: OrderStatus | null;
  userId: string;
} & LogFields &
  TimestampFields;

export interface OrderQuery {
  includeCarts?: boolean;
  queryString?: string;
  status?: OrderStatus[];
  userId?: string;
  deliveryIds?: string[];
  paymentIds?: string[];
  dateRange?: DateFilterInput;
  orderIds?: string[];
  paymentProviderIds?: string[];
  paymentStatus?: OrderPaymentStatus[];
  deliveryProviderIds?: string[];
  deliveryStatus?: OrderDeliveryStatus[];
}

export const OrdersCollection = async (db: mongodb.Db) => {
  const Orders = db.collection<Order>('orders');

  await buildDbIndexes<Order>(Orders, [
    {
      index: {
        _id: 'text',
        userId: 'text',
        orderNumber: 'text',
        status: 'text',
        'contact.emailAddress': 'text',
        'contact.telNumber': 'text',
      } as any,
      options: {
        weights: {
          _id: 8,
          userId: 3,
          orderNumber: 6,
          'contact.telNumber': 5,
          'contact.emailAddress': 4,
          status: 1,
        },
        name: 'order_fulltext_search',
      },
    },
  ]);

  await buildDbIndexes<Order>(Orders, [
    { index: { userId: 1, status: 1 } },
    { index: { status: 1, updated: 1 } },
    { index: { orderNumber: 1 }, options: { sparse: true } },
  ]);

  return Orders;
};
