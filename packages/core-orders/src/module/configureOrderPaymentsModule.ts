import { emit, registerEvents } from '@unchainedshop/events';
import { generateDbFilterById, generateDbObjectId, mongodb } from '@unchainedshop/mongodb';
import type { PricingCalculation } from '@unchainedshop/utils';
import { type OrderPayment, OrderPaymentStatus } from '../db/OrderPaymentsCollection.ts';

const ORDER_PAYMENT_EVENTS: string[] = ['ORDER_UPDATE_PAYMENT', 'ORDER_PAY'];

export const buildFindOrderPaymentByIdSelector = (orderPaymentId: string) =>
  generateDbFilterById(orderPaymentId) as mongodb.Filter<OrderPayment>;

export const configureOrderPaymentsModule = ({
  OrderPayments,
}: {
  OrderPayments: mongodb.Collection<OrderPayment>;
}) => {
  registerEvents(ORDER_PAYMENT_EVENTS);

  const normalizedStatus = (orderPayment: OrderPayment) => {
    return orderPayment.status === null
      ? OrderPaymentStatus.OPEN
      : (orderPayment.status as OrderPaymentStatus);
  };

  const updateStatus = async (
    orderPaymentId: string,
    {
      transactionId,
      status,
      info,
    }: { transactionId?: string; status: OrderPaymentStatus; info?: string },
  ) => {
    const date = new Date();
    const modifier: mongodb.UpdateFilter<OrderPayment> = {
      $set: { status, updated: new Date() },
      $push: {
        log: {
          date,
          status,
          info,
        },
      },
    };
    if (transactionId) {
      // eslint-disable-next-line
      // @ts-ignore
      modifier.$set.transactionId = transactionId;
    }
    if (status === OrderPaymentStatus.PAID) {
      // eslint-disable-next-line
      // @ts-ignore
      modifier.$set.paid = date;
    }

    const selector = buildFindOrderPaymentByIdSelector(orderPaymentId);
    return OrderPayments.findOneAndUpdate(selector, modifier, { returnDocument: 'after' });
  };

  return {
    // Queries
    findOrderPayment: async (
      {
        orderPaymentId,
      }: {
        orderPaymentId: string;
      },
      options?: mongodb.FindOptions,
    ) => {
      return OrderPayments.findOne(buildFindOrderPaymentByIdSelector(orderPaymentId), options);
    },

    findOrderPayments: async (
      {
        orderPaymentIds,
        paymentProviderIds,
        status,
      }: { orderPaymentIds?: string[]; paymentProviderIds?: string[]; status?: OrderPaymentStatus[] },
      options?: mongodb.FindOptions,
    ): Promise<OrderPayment[]> => {
      const selector: mongodb.Filter<OrderPayment> = {};
      if (orderPaymentIds?.length) selector._id = { $in: orderPaymentIds };
      if (paymentProviderIds?.length) selector.paymentProviderId = { $in: paymentProviderIds };
      if (status?.length)
        selector.status = {
          $in: status.includes(OrderPaymentStatus.OPEN) ? [...status, null] : status,
        };
      if (!Object.keys(selector).length) return [];
      return OrderPayments.find(selector, options).toArray();
    },
    findOrderPaymentByTransactionId: async (transactionId: string) => {
      return OrderPayments.findOne({ transactionId });
    },

    normalizedStatus,

    // Mutations

    create: async (
      doc: Omit<OrderPayment, '_id' | 'created'> & Pick<Partial<OrderPayment>, '_id' | 'created'>,
    ): Promise<OrderPayment> => {
      const { insertedId: orderPaymentId } = await OrderPayments.insertOne({
        _id: generateDbObjectId(),
        created: new Date(),
        ...doc,
        status: null,
        context: doc.context || {},
      });

      const orderPayment = (await OrderPayments.findOne(
        buildFindOrderPaymentByIdSelector(orderPaymentId),
      )) as OrderPayment;

      return orderPayment;
    },

    logEvent: async (orderPaymentId: string, event: any): Promise<boolean> => {
      const date = new Date();
      const modifier = {
        $push: {
          log: {
            date,
            status: undefined,
            info: JSON.stringify(event),
          },
        },
      };
      await OrderPayments.updateOne(generateDbFilterById(orderPaymentId), modifier);

      return true;
    },

    markAsPaid: async (orderPayment: OrderPayment, meta: any) => {
      if (normalizedStatus(orderPayment) !== OrderPaymentStatus.OPEN) return;

      await updateStatus(orderPayment._id, {
        status: OrderPaymentStatus.PAID,
        info: meta ? JSON.stringify(meta) : 'mark paid manually',
      });
      await emit('ORDER_PAY', { orderPayment });
    },

    updateContext: async (orderPaymentId: string, context: any) => {
      const selector = buildFindOrderPaymentByIdSelector(orderPaymentId);
      if (!context || Object.keys(context).length === 0) return OrderPayments.findOne(selector, {});

      const contextSetters = Object.fromEntries(
        Object.entries(context).map(([key, value]) => [`context.${key}`, value]),
      );
      const orderPayment = await OrderPayments.findOneAndUpdate(
        selector,
        {
          $set: {
            ...contextSetters,
            updated: new Date(),
          },
        },
        { returnDocument: 'after' },
      );

      if (!orderPayment) return null;
      await emit('ORDER_UPDATE_PAYMENT', {
        orderPayment,
      });
      return orderPayment;
    },

    updateStatus,

    updateCalculation: async <T extends PricingCalculation>(
      orderPaymentId: string,
      calculation: T[],
    ) => {
      return OrderPayments.findOneAndUpdate(
        buildFindOrderPaymentByIdSelector(orderPaymentId),
        {
          $set: {
            calculation,
            updated: new Date(),
          },
        },
        {
          returnDocument: 'after',
        },
      );
    },
    deleteOrderPayments: async (orderId: string) => {
      const { deletedCount } = await OrderPayments.deleteMany({ orderId });
      return deletedCount;
    },
  };
};

export type OrderPaymentsModule = ReturnType<typeof configureOrderPaymentsModule>;
