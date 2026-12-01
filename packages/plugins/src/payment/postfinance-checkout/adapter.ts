import { createLogger } from '@unchainedshop/logger';
import {
  type IPaymentActions,
  type IPaymentAdapter,
  PaymentAdapter,
  type PaymentChargeActionResult,
  PaymentError,
} from '@unchainedshop/core';
import { majorUnits, orderTotal } from '../order-total.ts';

import {
  confirmDeferredTransaction,
  createTransaction,
  getIframeJavascriptUrl,
  getLightboxJavascriptUrl,
  getPaymentPageUrl,
  getToken,
  getTransaction,
  refundTransaction,
  voidTransaction,
} from './api.ts';
import { orderIsPaid } from './utils.ts';
import { CompletionModes, IntegrationModes, type SignResponse } from './types.ts';
import {
  type TransactionCreate,
  type LineItem,
  LineItemType,
  TokenizationMode,
  TransactionCompletionBehavior,
  TransactionState,
  CreationEntityState,
} from './api-types.ts';

const {
  PFCHECKOUT_SPACE_ID,
  PFCHECKOUT_USER_ID,
  PFCHECKOUT_SECRET,
  PFCHECKOUT_SUCCESS_URL,
  PFCHECKOUT_FAILED_URL,
} = process.env;

const logger = createLogger('unchained:postfinance-checkout');

const newError = ({ code, message }: { code: string; message: string }) => {
  const error = new Error(message);
  error.name = `POSTFINANCE_${code}`;
  return error;
};

export const PostfinanceCheckout: IPaymentAdapter = {
  ...PaymentAdapter,

  key: 'shop.unchained.payment.postfinance-checkout',
  label: 'Postfinance Checkout',
  version: '1.0.0',

  typeSupported(type) {
    return type === 'GENERIC';
  },

  actions: (config, context) => {
    const adapter: IPaymentActions & {
      getCompletionMode: () => CompletionModes;
    } = {
      ...PaymentAdapter.actions(config, context),

      getCompletionMode() {
        return (
          (config.find((item) => item.key === 'completionMode')?.value as CompletionModes) ||
          CompletionModes.Deferred
        );
      },

      configurationError() {
        if (
          !PFCHECKOUT_SPACE_ID ||
          !PFCHECKOUT_USER_ID ||
          !PFCHECKOUT_SECRET ||
          !PFCHECKOUT_SUCCESS_URL ||
          !PFCHECKOUT_FAILED_URL
        ) {
          return PaymentError.INCOMPLETE_CONFIGURATION;
        }
        return null;
      },

      isActive() {
        if (adapter.configurationError() === null) return true;
        return false;
      },

      isPayLaterAllowed() {
        return false;
      },

      async validate(credentials) {
        if (!credentials.meta) return false;
        const { linkedSpaceId } = credentials.meta;
        const tokenData = await getToken(linkedSpaceId, credentials.token);
        return tokenData.state === CreationEntityState.ACTIVE;
      },

      sign: async (transactionContext: any = {}) => {
        const { orderPayment, order } = context;

        if (!order) throw new Error('No order in context, can only sign with order context');
        if (!orderPayment)
          throw new Error('No order payment in context, can only sign with order payment context');

        const { integrationMode = IntegrationModes.PaymentPage }: { integrationMode: IntegrationModes } =
          transactionContext;
        const completionMode = adapter.getCompletionMode();
        const total = await orderTotal(order, context.modules);
        const transaction: TransactionCreate = {
          currency: order.currencyCode,
          metaData: {
            orderPaymentId: orderPayment._id,
          },
          successUrl: `${transactionContext?.successUrl || PFCHECKOUT_SUCCESS_URL}?order_id=${
            orderPayment.orderId
          }`,
          failedUrl: `${transactionContext?.failedUrl || PFCHECKOUT_FAILED_URL}?order_id=${
            orderPayment.orderId
          }`,
          customerId: order?.userId || context?.userId,
          tokenizationMode: TokenizationMode.ALLOW_ONE_CLICK_PAYMENT,
        };

        if (completionMode === CompletionModes.Immediate) {
          transaction.completionBehavior = TransactionCompletionBehavior.COMPLETE_IMMEDIATELY;
        } else if (completionMode === CompletionModes.Deferred) {
          transaction.completionBehavior = TransactionCompletionBehavior.COMPLETE_DEFERRED;
        }

        if (total.amount) {
          const lineItemSum: LineItem = {
            name: `Bestellung ${orderPayment.orderId}`,
            type: LineItemType.FEE,
            quantity: 1,
            uniqueId: orderPayment.orderId,
            amountIncludingTax: majorUnits(total),
          };
          transaction.lineItems = [lineItemSum];
        }

        const transactionId = await createTransaction(transaction);

        if (!transactionId) throw new Error('Could not create transaction');

        let location: string | null = null;
        if (integrationMode === IntegrationModes.PaymentPage) {
          location = await getPaymentPageUrl(transactionId);
        } else if (integrationMode === IntegrationModes.Lightbox) {
          location = await getLightboxJavascriptUrl(transactionId);
        } else if (integrationMode === IntegrationModes.iFrame) {
          location = await getIframeJavascriptUrl(transactionId);
        }
        const res: SignResponse = {
          transactionId,
          location,
        };

        return JSON.stringify(res);
      },

      charge: async ({
        transactionId,
        paymentCredentials,
      }: {
        transactionId: string;
        paymentCredentials: any;
      }) => {
        if (paymentCredentials && !transactionId) {
          // Directly charge the customer based on existing token!
          throw new Error('Not implemented yet');
        }
        if (!transactionId) return false; // checkout without payment

        const transaction = await getTransaction(transactionId);

        if (!transaction) {
          logger.error(`Transaction #${transactionId}: Transaction not found`);
          throw newError({
            code: `TRANSACTION_NOT_FOUND`,
            message: 'Payment declined',
          });
        }

        const { order, orderPayment } = context;
        if (!orderPayment) throw new Error('No order payment in context, cannot charge payment');
        if (!order) throw new Error('No order in context, can only sign with order context');

        const total = await orderTotal(order, context.modules);
        const isPaid = orderIsPaid(total, transaction);
        if (!isPaid) {
          logger.error(`Transaction #${transactionId}: Invalid state / Amount incorrect`);
          throw newError({
            code: `STATE_${transaction.state?.toUpperCase()}`,
            message: 'Invalid state / Amount incorrect',
          });
        }

        if (transaction.metaData?.orderPaymentId !== orderPayment._id) {
          logger.error(`Transaction #${transactionId}: Invalid state / Amount incorrect`);
          throw newError({
            code: `TRANSACTION_ALREADY_USED`,
            message: 'Transaction already used in previous checkout',
          });
        }

        const { id, ...tokenMeta } = transaction.token || {};

        return {
          transaction,
          transactionId: String(transaction.id),
          credentials: id && {
            ...tokenMeta,
            token: id.toString(),
          },
        } as PaymentChargeActionResult;
      },

      cancel: async () => {
        const { orderPayment, order } = context;
        if (!order) throw new Error('No order in context, can only cancel with order context');
        if (!orderPayment?.transactionId) {
          return false;
        }
        const { transactionId } = orderPayment;
        const transaction = await getTransaction(transactionId);
        if (transaction.metaData?.orderPaymentId !== orderPayment._id) return false;
        if (transaction.state === TransactionState.VOIDED) return true;
        if (transaction.state === TransactionState.AUTHORIZED) return voidTransaction(transactionId);
        if (
          transaction.state === TransactionState.COMPLETED ||
          transaction.state === TransactionState.FULFILL
        ) {
          return refundTransaction(transactionId, transaction.completedAmount as number);
        }
        return false;
      },

      confirm: async () => {
        const { orderPayment } = context;
        if (!orderPayment?.transactionId) {
          return false;
        }
        const { transactionId } = orderPayment;
        const transaction = await getTransaction(transactionId);
        if (transaction.state === TransactionState.AUTHORIZED) {
          if (!(await confirmDeferredTransaction(transactionId))) {
            throw new Error(`Transaction ${transactionId} could not be completed`);
          }
          return true;
        }
        if (
          transaction.state === TransactionState.COMPLETED ||
          transaction.state === TransactionState.FULFILL
        ) {
          return true;
        }
        throw new Error(`Transaction ${transactionId} cannot be completed (${transaction.state})`, {
          cause: PaymentError.NOT_CAPTURABLE,
        });
      },
    };

    return adapter;
  },
};
