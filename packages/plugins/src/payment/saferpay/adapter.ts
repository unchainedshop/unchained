import { mongodb } from '@unchainedshop/mongodb';
import { type PaymentPageInitializeInput, createSaferpayClient } from './api/index.ts';
import { buildSignature } from './buildSignature.ts';
import type { SaferpayTransactionsModule } from './module.ts';
import { type IPaymentAdapter, PaymentAdapter, PaymentError } from '@unchainedshop/core';
import { isoMinorUnits, orderTotal } from '../order-total.ts';

const newSaferpayError = ({ code, message }: { code: string; message?: string }) => {
  const error = new Error(message || code);
  error.name = `SAFERPAY_${code}`;
  return error;
};

const addTransactionId = (urlString, saferpayTransactionId) => {
  const urlWithTransactionId = new URL(urlString);
  urlWithTransactionId.searchParams.append('transactionId', saferpayTransactionId.toString('hex'));
  return urlWithTransactionId.href;
};

export const WorldlineSaferpay: IPaymentAdapter = {
  ...PaymentAdapter,

  key: 'shop.unchained.payment.saferpay',
  label: 'Worldline Saferpay API',
  version: '1.38.0',

  typeSupported(type) {
    return type === 'GENERIC';
  },

  actions: (config, context) => {
    const { modules } = context as typeof context & {
      modules: SaferpayTransactionsModule;
    };

    const {
      SAFERPAY_BASE_URL = 'https://test.saferpay.com/api',
      SAFERPAY_CUSTOMER_ID,
      SAFERPAY_WEBHOOK_PATH = '/payment/saferpay/webhook',
      SAFERPAY_RETURN_PATH = '/saferpay/return',
      ROOT_URL = 'http://localhost:4010',
      EMAIL_WEBSITE_URL,
      SAFERPAY_API_USER,
      SAFERPAY_API_PASSWORD,
      // Deprecated v4.8 names, kept as fallback so existing configurations keep working
      SAFERPAY_USER,
      SAFERPAY_PW,
    } = process.env;

    const apiUser = SAFERPAY_API_USER || SAFERPAY_USER;
    const apiPassword = SAFERPAY_API_PASSWORD || SAFERPAY_PW;

    const adapter = {
      ...PaymentAdapter.actions(config, context),

      getTerminalId() {
        return config.find((item) => item.key === 'terminalId')?.value;
      },

      configurationError() {
        if (
          !SAFERPAY_BASE_URL ||
          !SAFERPAY_CUSTOMER_ID ||
          !apiUser ||
          !apiPassword ||
          !adapter.getTerminalId()
        ) {
          return PaymentError.INCOMPLETE_CONFIGURATION;
        }
        return null as unknown as PaymentError;
      },

      isActive() {
        if (adapter.configurationError() === null) return true;
        return false;
      },

      isPayLaterAllowed() {
        return false;
      },

      sign: async (transactionContext: any = {}) => {
        const { orderPayment, order } = context;

        if (!orderPayment || !order) {
          throw new Error('orderPayment or order not found');
        }
        const totalAmount = isoMinorUnits(await orderTotal(order, modules));

        const saferpayTransactionId = await modules.saferpayTransactions.createTransaction(
          orderPayment._id,
        );

        const signature = await buildSignature(saferpayTransactionId.toString('hex'), orderPayment._id);
        const paymentPageInitInput: PaymentPageInitializeInput = {
          ...(transactionContext || {}),
          TerminalId: adapter.getTerminalId(),
          Payment: {
            Amount: {
              Value: totalAmount.toString(),
              CurrencyCode: order.currencyCode,
            },
            OrderId: order._id,
            Description: transactionContext.description || 'Bestellung',
            ...(transactionContext?.Payment || {}),
          },
          ReturnUrl: {
            Url: `${EMAIL_WEBSITE_URL || ROOT_URL}${SAFERPAY_RETURN_PATH}`,
            ...(transactionContext?.ReturnUrl || {}),
          },
          Notification: {
            SuccessNotifyUrl: `${ROOT_URL}${SAFERPAY_WEBHOOK_PATH}?orderPaymentId=${orderPayment._id}&signature=${signature}`,
          },
        };

        paymentPageInitInput.ReturnUrl.Url = addTransactionId(
          paymentPageInitInput.ReturnUrl.Url,
          saferpayTransactionId,
        );

        paymentPageInitInput.Notification!.SuccessNotifyUrl = addTransactionId(
          paymentPageInitInput.Notification!.SuccessNotifyUrl,
          saferpayTransactionId,
        );

        const api = createSaferpayClient();
        const paymentPageInit = await api.paymentPageInitialize(orderPayment, paymentPageInitInput);

        await modules.saferpayTransactions.setToken(saferpayTransactionId, paymentPageInit.Token);

        return JSON.stringify({
          location: paymentPageInit.RedirectUrl,
          token: paymentPageInit.Token,
          transactionId: saferpayTransactionId.toString('hex'),
        });
      },

      charge: async ({ transactionId }: { transactionId: string }) => {
        const { orderPayment, order } = context;

        if (!orderPayment || !order) {
          throw new Error('orderPayment or order not found');
        }
        const totalAmount = isoMinorUnits(await orderTotal(order, modules));

        const saferpayTransactionId = mongodb.ObjectId.createFromHexString(transactionId);
        const saferpayTransaction =
          await modules.saferpayTransactions.findTransactionById(saferpayTransactionId);

        if (!saferpayTransaction?.token || saferpayTransaction.orderPaymentId !== orderPayment._id) {
          throw new Error('No initialized transaction Token');
        }

        const api = createSaferpayClient();
        const paymentPageAssert = await api.paymentPageAssert(orderPayment, {
          Token: saferpayTransaction.token,
        });

        const success =
          !paymentPageAssert.ErrorMessage &&
          paymentPageAssert.Transaction.Amount.Value === totalAmount.toString() &&
          paymentPageAssert.Transaction.Amount.CurrencyCode === order.currencyCode &&
          (paymentPageAssert.Transaction.Status === 'AUTHORIZED' ||
            paymentPageAssert.Transaction.Status === 'CAPTURED');
        if (success) {
          return {
            transactionId: saferpayTransactionId.toHexString(),
            settledTransaction: paymentPageAssert.Transaction,
            // arbitraryFields,
            // credentials,
          };
        }

        throw newSaferpayError({
          code: paymentPageAssert.ErrorName || `WRONG_STATUS_${paymentPageAssert.Transaction.Status}`,
          message: paymentPageAssert.ErrorMessage,
        });
      },

      async confirm() {
        const { orderPayment } = context;

        if (!orderPayment) {
          throw new Error('orderPayment not found');
        }
        const { transactionId } = orderPayment;
        if (!transactionId) return false;

        const saferpayTransaction = await modules.saferpayTransactions.findTransactionById(
          mongodb.ObjectId.createFromHexString(transactionId),
        );

        if (!saferpayTransaction?.token) {
          throw new Error('No initialized transaction Token');
        }

        const api = createSaferpayClient();
        const paymentPageAssert = await api.paymentPageAssert(orderPayment, {
          Token: saferpayTransaction.token,
        });

        const status = paymentPageAssert.Transaction?.Status;
        if (status === 'CAPTURED' || status === 'PENDING') return true;
        if (status !== 'AUTHORIZED') {
          throw new Error(
            `Saferpay transaction ${transactionId} cannot be captured (${status ?? paymentPageAssert.ErrorName})`,
            { cause: PaymentError.NOT_CAPTURABLE },
          );
        }
        const transactionCaptureRes = await api.transactionCapture(orderPayment, {
          TransactionReference: {
            TransactionId: paymentPageAssert.Transaction.Id,
          },
        });
        if (
          transactionCaptureRes.Status !== 'CAPTURED' &&
          transactionCaptureRes.Status !== 'PENDING' &&
          transactionCaptureRes.ErrorName !== 'TRANSACTION_ALREADY_CAPTURED'
        ) {
          throw new Error(
            `Saferpay transaction ${transactionId} was not captured (${transactionCaptureRes.ErrorName})`,
          );
        }
        return true;
      },

      cancel: async () => {
        const { orderPayment } = context;

        if (!orderPayment) {
          throw new Error('orderPayment not found');
        }

        const { transactionId } = orderPayment;
        if (!transactionId) return false;

        const saferpayTransaction = await modules.saferpayTransactions.findTransactionById(
          mongodb.ObjectId.createFromHexString(transactionId),
        );

        if (!saferpayTransaction?.token || saferpayTransaction.orderPaymentId !== orderPayment._id) {
          return false;
        }

        const api = createSaferpayClient();
        const paymentPageAssert = await api.paymentPageAssert(orderPayment, {
          Token: saferpayTransaction.token,
        });

        const status = paymentPageAssert.Transaction?.Status;
        if (status === 'CANCELED') return true;
        if (status !== 'AUTHORIZED') return false;
        const transactionCancelRes = await api.transactionCancel(orderPayment, {
          TransactionReference: {
            TransactionId: paymentPageAssert.Transaction.Id,
          },
        });

        return transactionCancelRes.TransactionId === paymentPageAssert.Transaction.Id;
      },
    };

    return adapter;
  },
};
