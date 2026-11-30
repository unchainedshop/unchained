import type { IBaseDirector } from '@unchainedshop/utils';
import { createLogger } from '@unchainedshop/logger';
import {
  PaymentError,
  type IPaymentActions,
  type IPaymentAdapter,
  type PaymentContext,
  PaymentAdapter,
} from './PaymentAdapter.ts';
import type { PaymentProvider } from '@unchainedshop/core-payment';
import { type Order, type OrderPayment, OrderPaymentStatus } from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';
import { createServiceError } from '../errors.ts';
import { registryDirector } from './registryDirector.ts';

const buildPaymentProviderActionsContext = (
  orderPayment: OrderPayment,
  { transactionContext, ...rest }: { transactionContext: any; userId: string },
): PaymentContext => ({
  ...rest,
  orderPayment,
  transactionContext: {
    ...(transactionContext || {}),
    ...(orderPayment.context || {}),
  },
});

const failingAs = async <T>(name: string, orderPaymentId: string, action: () => Promise<T>) => {
  try {
    return await action();
  } catch (error) {
    throw createServiceError(name, error.message, { orderPaymentId, reason: error.message });
  }
};

export type IPaymentDirector = IBaseDirector<IPaymentAdapter> & {
  confirmOrderPayment: (
    order: Order,
    paymentContext: {
      transactionContext: any;
      userId: string;
    },
    unchainedAPI,
  ) => Promise<OrderPayment>;

  cancelOrderPayment: (
    order: Order,
    paymentContext: {
      transactionContext: any;
      userId: string;
    },
    unchainedAPI,
  ) => Promise<OrderPayment>;

  chargeOrderPayment: (
    order: Order,
    context: {
      transactionContext: any;
      userId: string;
    },
    unchainedAPI,
  ) => Promise<OrderPayment>;

  actions: (
    paymentProvider: PaymentProvider,
    paymentContext: PaymentContext,
    unchainedAPI,
  ) => Promise<IPaymentActions>;
};
const logger = createLogger('unchained:core:payment');
export const PaymentDirector: IPaymentDirector = {
  ...registryDirector<IPaymentAdapter>(PaymentAdapter.adapterType!),

  actions: async (paymentProvider, paymentContext, unchainedAPI) => {
    const Adapter = PaymentDirector.getAdapter(paymentProvider.adapterKey) as IPaymentAdapter;

    if (!Adapter) {
      throw new Error(`Payment Plugin ${paymentProvider.adapterKey} not available`);
    }

    const newPaymentContext: PaymentContext = {
      ...paymentContext,
    };

    if (paymentContext?.orderPayment) {
      const { modules } = unchainedAPI;
      const { orderId } = paymentContext.orderPayment;
      const order =
        paymentContext?.order ||
        (await modules.orders.findOrder({
          orderId,
        }));

      newPaymentContext.order = order;
    }

    const context = { ...newPaymentContext, ...unchainedAPI, paymentProvider };
    const adapter = Adapter.actions(paymentProvider.configuration, context);

    return {
      configurationError: () => {
        try {
          const error = adapter.configurationError();
          return error;
        } catch {
          return PaymentError.ADAPTER_NOT_FOUND;
        }
      },

      isActive: () => {
        try {
          return adapter.isActive(paymentContext.transactionContext);
        } catch (error) {
          logger.error(error);
          return false;
        }
      },

      isPayLaterAllowed: () => {
        try {
          return adapter.isPayLaterAllowed(paymentContext.transactionContext);
        } catch (error) {
          logger.error(error);
          return false;
        }
      },

      charge: async () => {
        return adapter.charge(paymentContext.transactionContext);
      },

      register: async () => {
        return adapter.register(paymentContext.transactionContext);
      },

      sign: async () => {
        return adapter.sign(paymentContext.transactionContext);
      },

      validate: async () => {
        const validated = await adapter.validate(paymentContext.token);
        return !!validated;
      },

      cancel: async () => {
        return adapter.cancel(paymentContext.transactionContext);
      },

      confirm: async () => {
        return adapter.confirm(paymentContext.transactionContext);
      },
    };
  },

  confirmOrderPayment: async (
    order: Order,
    paymentContext: {
      transactionContext: any;
      userId: string;
    },
    unchainedAPI,
  ): Promise<OrderPayment> => {
    const { modules } = unchainedAPI;

    const orderPayment =
      order.paymentId &&
      (await modules.orders.payments.findOrderPayment({
        orderPaymentId: order.paymentId,
      }));

    if (!orderPayment) throw new Error('Order payment not set');

    if (modules.orders.payments.normalizedStatus(orderPayment) !== OrderPaymentStatus.PAID) {
      return orderPayment;
    }

    const paymentProvider = await modules.payment.paymentProviders.findProvider({
      paymentProviderId: orderPayment.paymentProviderId,
    });
    const actions = await PaymentDirector.actions(
      paymentProvider,
      buildPaymentProviderActionsContext(orderPayment, paymentContext),
      unchainedAPI,
    );

    const arbitraryResponseData = await failingAs(
      'OrderPaymentConfirmationError',
      orderPayment._id,
      actions.confirm,
    );

    if (arbitraryResponseData) {
      return modules.orders.payments.updateStatus(orderPayment._id, {
        status: OrderPaymentStatus.PAID,
        info: JSON.stringify(arbitraryResponseData),
      });
    }

    return orderPayment;
  },

  cancelOrderPayment: async (
    order: Order,
    paymentContext: {
      transactionContext: any;
      userId: string;
    },
    unchainedAPI,
  ): Promise<OrderPayment> => {
    const { modules } = unchainedAPI;

    const orderPayment =
      order.paymentId &&
      (await modules.orders.payments.findOrderPayment({
        orderPaymentId: order.paymentId,
      }));

    if (!orderPayment) throw new Error('Order payment not set');

    if (modules.orders.payments.normalizedStatus(orderPayment) !== OrderPaymentStatus.PAID) {
      return orderPayment;
    }

    const paymentProvider = await modules.payment.paymentProviders.findProvider({
      paymentProviderId: orderPayment.paymentProviderId,
    });
    const actions = await PaymentDirector.actions(
      paymentProvider,
      buildPaymentProviderActionsContext(orderPayment, paymentContext),
      unchainedAPI,
    );
    const arbitraryResponseData = await failingAs(
      'OrderPaymentCancellationError',
      orderPayment._id,
      actions.cancel,
    );

    if (arbitraryResponseData) {
      return modules.orders.payments.updateStatus(orderPayment._id, {
        status: OrderPaymentStatus.REFUNDED,
        info: JSON.stringify(arbitraryResponseData),
      });
    }

    return orderPayment;
  },

  chargeOrderPayment: async (
    order: Order,
    context: {
      transactionContext: any;
      userId: string;
    },
    unchainedAPI: { modules: Modules },
  ): Promise<OrderPayment> => {
    const { modules } = unchainedAPI;

    const orderPayment =
      order.paymentId &&
      (await modules.orders.payments.findOrderPayment({
        orderPaymentId: order.paymentId,
      }));

    if (!orderPayment) throw new Error('Order payment not set');

    if (modules.orders.payments.normalizedStatus(orderPayment) !== OrderPaymentStatus.OPEN) {
      return orderPayment;
    }

    const chargeContext = buildPaymentProviderActionsContext(orderPayment, context);
    const requestedCredentials = chargeContext.transactionContext.paymentCredentials;
    if (
      requestedCredentials !== undefined &&
      (typeof requestedCredentials?.token !== 'string' || !requestedCredentials.token.trim())
    ) {
      throw createServiceError(
        'PaymentCredentialsInvalidError',
        'A stored payment credential token is required',
      );
    }
    const paymentCredentials = await modules.payment.paymentCredentials.findPaymentCredential({
      userId: order.userId,
      paymentProviderId: orderPayment.paymentProviderId,
      ...(requestedCredentials ? { token: requestedCredentials.token } : { isPreferred: true }),
    });
    if (requestedCredentials && !paymentCredentials)
      throw createServiceError('PaymentCredentialsNotFoundError', 'Stored payment credential not found');

    const paymentProvider = await modules.payment.paymentProviders.findProvider({
      paymentProviderId: orderPayment.paymentProviderId,
    });

    if (!paymentProvider)
      throw new Error('Payment provider not found: ' + orderPayment.paymentProviderId);

    const actions = await PaymentDirector.actions(
      paymentProvider,
      {
        ...chargeContext,
        transactionContext: { ...chargeContext.transactionContext, paymentCredentials },
      },
      unchainedAPI,
    );
    const result = await actions.charge();

    if (!result) return orderPayment;

    const { credentials, ...arbitraryResponseData } = result;

    if (credentials) {
      const { token, ...meta } = credentials;
      await modules.payment.paymentCredentials.upsertCredentials({
        userId: order.userId,
        paymentProviderId: orderPayment.paymentProviderId,
        token,
        ...meta,
      });
    }

    if (arbitraryResponseData) {
      const { transactionId, ...info } = arbitraryResponseData;
      return modules.orders.payments.updateStatus(orderPayment._id, {
        transactionId,
        status: OrderPaymentStatus.PAID,
        info: JSON.stringify(info),
      }) as Promise<OrderPayment>;
    }

    return orderPayment;
  },
};
