import { createLogger } from '@unchainedshop/logger';
import createDatatransAPI from './api/index.ts';
import type {
  AuthorizeAuthenticatedResponseSuccess,
  AuthorizeResponseSuccess,
  InitResponseSuccess,
  ResponseError,
  StatusResponseSuccess,
  ValidateResponseSuccess,
} from './api/types.ts';
import parseRegistrationData from './parseRegistrationData.ts';
import build3DSCardholder, {
  withCardCardholder,
  withSecureFieldsCardholder,
} from './build3DSCardholder.ts';
import {
  type IPaymentAdapter,
  PaymentAdapter,
  PaymentError,
  PaymentPricingRowCategory,
  PaymentPricingSheet,
} from '@unchainedshop/core';
import type { OrderPayment } from '@unchainedshop/core-orders';
import { isoMinorUnits, orderTotal, type OrderTotal } from '../order-total.ts';
import type { PaymentConfiguration } from '@unchainedshop/core-payment';

const logger = createLogger('unchained:datatrans');

// v2
const {
  DATATRANS_SECRET,
  DATATRANS_SIGN_KEY,
  DATATRANS_API_ENDPOINT = 'https://api.sandbox.datatrans.com',
  DATATRANS_MERCHANT_ID,
} = process.env;

const newDatatransError = ({ code, message }: { code: string; message: string }) => {
  const error = new Error(message);
  error.name = `DATATRANS_${code}`;
  return error;
};

const throwIfResponseError = (result) => {
  if ((result as ResponseError).error) {
    const rawError = (result as ResponseError).error;
    throw newDatatransError(rawError);
  }
};

const getMarketplaceSplits = async ({
  orderPayment,
  config,
  total,
}: {
  orderPayment: OrderPayment;
  config: PaymentConfiguration;
  total: OrderTotal;
}): Promise<
  {
    subMerchantId: string;
    amount: number;
    commission: number;
  }[]
> => {
  const pricingForOrderPayment = PaymentPricingSheet({
    calculation: orderPayment.calculation,
    currencyCode: total.currencyCode,
  });
  const inMinorUnits = (amount: number) => isoMinorUnits({ ...total, amount });

  const roundedTotal = inMinorUnits(total.amount);

  const splits = config
    .filter((item) => item.key === 'marketplaceSplit')
    .map((item) => {
      const [subMerchantId, staticDiscountId, sharePercentage] = (item.value || '')
        .split(';')
        .map((f) => f.trim());

      const { amount: discountSum } = pricingForOrderPayment.total({
        category: PaymentPricingRowCategory.Discount,
        discountId: staticDiscountId,
      });
      const shareFactor = sharePercentage ? parseInt(sharePercentage, 10) / 100 : 1;
      const amount = inMinorUnits(total.amount * shareFactor);
      const commission = inMinorUnits(discountSum * -1 * shareFactor);

      return {
        subMerchantId,
        amount,
        commission,
      };
    });

  // Adjust the last split so the sum of all split amounts equals the rounded total
  if (splits.length > 0) {
    const splitsSum = splits.reduce((sum, s) => sum + s.amount, 0);
    splits[splits.length - 1].amount += roundedTotal - splitsSum;
  }

  return splits;
};

export const Datatrans: IPaymentAdapter = {
  ...PaymentAdapter,

  key: 'shop.unchained.datatrans',
  label: 'Datatrans',
  version: '2.0.0',

  initialConfiguration: [
    {
      key: 'merchantId',
      value: null,
    },
  ],

  typeSupported(type) {
    return type === 'GENERIC';
  },

  actions: (config, context) => {
    const getMerchantId = (): string | undefined => {
      return config.find((item) => item.key === 'merchantId')?.value || DATATRANS_MERCHANT_ID;
    };

    const api = () => {
      const merchantId = getMerchantId();
      if (!DATATRANS_SECRET) throw new Error('Credential DATATRANS_SECRET not Set');
      if (!merchantId) throw new Error('Credential Merchant ID not configured');
      if (!DATATRANS_API_ENDPOINT) throw new Error('Credential DATATRANS_API_ENDPOINT not Set');
      return createDatatransAPI(DATATRANS_API_ENDPOINT, merchantId!, DATATRANS_SECRET);
    };

    const shouldSettleInUnchained = () => {
      return config.reduce((current, item) => {
        if (item.key === 'settleInUnchained') return Boolean(item.value);
        return current;
      }, true);
    };

    const authorize = async (
      total: OrderTotal,
      { paymentCredentials, ...arbitraryFields },
    ): Promise<string> => {
      const { order, orderPayment } = context;

      if (!orderPayment) throw new Error('Order Payment missing in context');
      if (!order) throw new Error('Order missing in context');

      const refno = Buffer.from(orderPayment._id, 'hex').toString('base64');
      const userId = order?.userId || context?.userId;
      const refno2 = userId;
      const splits = await getMarketplaceSplits({
        orderPayment,
        config,
        total,
      });
      const result = await api().authorize({
        ...arbitraryFields,
        amount: isoMinorUnits(total),
        currency: total.currencyCode,
        refno,
        refno2,
        autoSettle: false,
        customer: {
          id: userId,
        },
        marketplace: splits.length
          ? {
              splits,
            }
          : undefined,
        [paymentCredentials.meta.objectKey]: JSON.parse(paymentCredentials.token),
      });
      throwIfResponseError(result);
      return (result as AuthorizeResponseSuccess).transactionId;
    };

    const authorizeAuth = async (
      total: OrderTotal,
      { transactionId, refno, refno2, ...arbitraryFields },
    ): Promise<string> => {
      const result = await api().authorizeAuthenticated({
        ...arbitraryFields,
        transactionId,
        amount: isoMinorUnits(total),
        currency: total.currencyCode,
        refno,
        refno2,
        autoSettle: false,
      });
      throwIfResponseError(result);
      return (result as AuthorizeAuthenticatedResponseSuccess).acquirerAuthorizationCode;
    };

    const isTransactionAmountValid = (total: OrderTotal, transaction: StatusResponseSuccess) => {
      const { currencyCode } = total;
      const amount = isoMinorUnits(total);
      if (
        transaction.currency !== currencyCode ||
        (transaction.detail.authorize as any)?.amount !== amount
      ) {
        logger.info(
          `currency: ${transaction.currency} === ${currencyCode} => ${
            transaction.currency === currencyCode
          }, amount: ${(transaction.detail.authorize as any)?.amount} === ${amount} => ${
            (transaction.detail.authorize as any)?.amount === amount
          }`,
        );
        return false;
      }
      return true;
    };

    const checkIfTransactionAmountValid = (
      total: OrderTotal,
      transactionId: string,
      transaction: StatusResponseSuccess,
    ) => {
      if (!isTransactionAmountValid(total, transaction)) {
        logger.error(
          `Transaction declined / Transaction ID ${transactionId} because of amount/currency mismatch`,
        );
        throw newDatatransError({
          code: `YOU_HAVE_TO_PAY_THE_FULL_AMOUNT_DUDE`,
          message: 'Amount / Currency Mismatch with Cart',
        });
      }
    };

    const settle = async (
      total: OrderTotal,
      { transactionId, refno, refno2, extensions },
    ): Promise<boolean> => {
      const { orderPayment } = context;
      if (!orderPayment) throw new Error('Order Payment missing in context');
      const splits = await getMarketplaceSplits({
        orderPayment,
        config,
        total,
      });
      const result = await api().settle({
        transactionId,
        amount: isoMinorUnits(total),
        refno,
        refno2,
        currency: total.currencyCode,
        marketplace: splits.length
          ? {
              splits,
            }
          : undefined,
        extensions,
      });
      throwIfResponseError(result);
      return result as boolean;
    };

    const cancel = async ({ transactionId, refno }): Promise<boolean> => {
      const result = await api().cancel({
        transactionId,
        refno,
      });
      throwIfResponseError(result);
      return result as boolean;
    };

    const adapterActions = {
      ...PaymentAdapter.actions(config, context),

      configurationError() {
        if (!getMerchantId() || !DATATRANS_SECRET || !DATATRANS_SIGN_KEY) {
          return PaymentError.INCOMPLETE_CONFIGURATION;
        }
        return null;
      },

      isActive() {
        if (adapterActions.configurationError() === null) return true;
        return false;
      },

      isPayLaterAllowed() {
        return false;
      },

      async sign(transactionContext: any = {}) {
        const { useSecureFields = false, ...arbitraryFields } = transactionContext || {};
        const { orderPayment, paymentProvider, order } = context;
        const refno = Buffer.from(orderPayment ? orderPayment._id : paymentProvider._id, 'hex').toString(
          'base64',
        );
        const userId = order?.userId || context?.userId;
        const refno2 = userId;
        const total = order && (await orderTotal(order, context.modules));
        const price = total ? { amount: isoMinorUnits(total), currencyCode: total.currencyCode } : {};

        // Datatrans requires 3DS consumer data (cardholder name, email, phone) in the
        // init/secureFields request. Derive it from the order; callers can still override.
        // Placement differs per endpoint: secureFields uses a top-level ['3D'], the
        // init/redirect endpoint uses card['3D'] (verified against the Datatrans sandbox).
        const cardholder = build3DSCardholder(order);

        if (useSecureFields) {
          // The secureFields endpoint only accepts currency/amount/returnUrl/3D — it rejects
          // refno/refno2/customer (those are set later, at the authenticated authorize step).
          const result = await api().secureFields({
            ...withSecureFieldsCardholder(arbitraryFields, cardholder),
            currency: price.currencyCode || 'CHF',
            amount: price.amount,
          });
          throwIfResponseError(result);
          return JSON.stringify(result as InitResponseSuccess);
        }
        const result = await api().init({
          ...withCardCardholder(arbitraryFields, cardholder),
          currency: price.currencyCode || 'CHF',
          refno,
          refno2,
          customer: {
            id: userId,
          },
          amount: price.amount,
        });
        throwIfResponseError(result);
        return JSON.stringify(result as InitResponseSuccess);
      },

      async validate(credentials) {
        if (!credentials.meta) return false;
        const { objectKey, currency } = credentials.meta;
        const result = await api().validate({
          refno: `valid-${Date.now()}`,
          currency,
          [objectKey]: JSON.parse(credentials.token),
        });
        return Boolean((result as ValidateResponseSuccess)?.transactionId);
      },

      async register(transactionResponse) {
        const { transactionId } = transactionResponse;
        const result = (await api().status({
          transactionId,
        })) as StatusResponseSuccess;
        if (
          result.transactionId &&
          result.refno2 === context.userId &&
          result.type === 'card_check' &&
          typeof result.refno === 'string' &&
          Buffer.from(result.refno, 'base64').toString('hex') === context.paymentProvider._id
        ) {
          return parseRegistrationData(result);
        }
        return null;
      },

      async confirm() {
        if (!shouldSettleInUnchained()) return false;
        const { orderPayment, transactionContext } = context;

        if (!orderPayment) throw new Error('Order Payment missing in context');

        const { transactionId } = orderPayment;

        const { extensions } = transactionContext || {};

        if (!transactionId) {
          return false;
        }
        const transaction: StatusResponseSuccess = (await api().status({
          transactionId,
        })) as StatusResponseSuccess;
        throwIfResponseError(transaction);
        const { status } = transaction;

        if (status !== 'authorized' && status !== 'settled' && status !== 'transmitted') {
          throw new Error(`Transaction ${transactionId} cannot be captured (${status})`, {
            cause: PaymentError.NOT_CAPTURABLE,
          });
        }

        if (status === 'authorized') {
          // either settle or cancel
          // if further deferred settlement is active, don't settle in unchained and hand off
          // settlement to other systems
          const { order } = context;
          if (!order) throw new Error('Order missing in context');
          await settle(await orderTotal(order, context.modules), {
            transactionId,
            refno: transaction.refno,
            refno2: transaction.refno2,
            extensions,
          });
        }
        return true;
      },

      async cancel() {
        if (!shouldSettleInUnchained()) return false;
        const { orderPayment } = context;

        if (!orderPayment) throw new Error('Order Payment missing in context');

        const { transactionId } = orderPayment;
        if (!transactionId) {
          return false;
        }
        const transaction: StatusResponseSuccess = (await api().status({
          transactionId,
        })) as StatusResponseSuccess;
        throwIfResponseError(transaction);
        const { status } = transaction;
        if (transaction.refno !== Buffer.from(orderPayment._id, 'hex').toString('base64')) return false;

        if (status === 'authorized') {
          // either settle or cancel
          // if further deferred settlement is active, don't settle in unchained and hand off
          // settlement to other systems
          await cancel({
            transactionId,
            refno: transaction.refno,
          });
        }
        return true;
      },

      async charge({
        transactionId: rawTransactionId,
        paymentCredentials,
        authorizeAuthenticated,
        ...arbitraryFields
      }) {
        if (!rawTransactionId && !paymentCredentials) {
          logger.warn(
            'Not trying to charge because of missing payment authorization response, return false to provide later',
          );
          return false;
        }

        const { order } = context;
        if (!order) throw new Error('Order missing in context');
        const total = await orderTotal(order, context.modules);

        const transactionId =
          rawTransactionId ||
          (await authorize(total, {
            ...arbitraryFields,
            paymentCredentials,
          }));

        const transaction: StatusResponseSuccess = (await api().status({
          transactionId,
        })) as StatusResponseSuccess;
        throwIfResponseError(transaction);

        if (!transaction) {
          throw newDatatransError({
            code: `TRANSACTION_NOT_FOUND`,
            message: 'Amount / Currency Mismatch with Cart',
          });
        }
        let { status } = transaction;

        if (status === 'canceled' || status === 'failed') {
          logger.error(
            `Payment declined or canceled with Transaction ID ${transactionId} and status ${status}`,
          );
          throw newDatatransError({
            code: `STATUS_${status.toUpperCase()}`,
            message: 'Payment declined or canceled',
          });
        }

        const isForeignTransaction =
          rawTransactionId &&
          context.orderPayment &&
          (status === 'authorized' || status === 'settled') &&
          transaction.refno !== Buffer.from(context.orderPayment._id, 'hex').toString('base64');
        if (isForeignTransaction) {
          throw newDatatransError({
            code: 'REFNO_MISMATCH',
            message: 'Transaction belongs to another order payment',
          });
        }

        if (status === 'authenticated') {
          if (authorizeAuthenticated) {
            checkIfTransactionAmountValid(total, transactionId, transaction);
            // refno/refno2 must be set on the authorize call: secureFields transactions carry
            // neither (the init endpoint rejects them), so derive them from the order context
            // (identical to authorize()) and fall back to the transaction for the redirect flow.
            const { orderPayment } = context;
            const userId = order?.userId || context?.userId;
            const refno = orderPayment
              ? Buffer.from(orderPayment._id, 'hex').toString('base64')
              : transaction.refno;
            const refno2 = userId || transaction.refno2;
            await authorizeAuth(total, {
              ...(authorizeAuthenticated || {}),
              transactionId,
              refno,
              refno2,
            });
            status = 'authorized';
          } else {
            logger.error(`Transaction declined / Transaction ID ${transactionId} not authorized yet`);
            throw newDatatransError({
              code: `STATUS_${status.toUpperCase()}`,
              message: 'Payment authenticated but not authorized',
            });
          }
        }

        if (status === 'authorized' || status === 'settled') {
          let settledTransaction = transaction;
          let credentials;
          // here we try to guard us against a potential
          // network hicup or registration data parsing error
          // at the dumbest possible moment
          try {
            checkIfTransactionAmountValid(total, transactionId, settledTransaction);
            credentials = await parseRegistrationData(settledTransaction);
            const result = await api().status({
              transactionId,
            });
            if ((result as ResponseError)?.error) {
              settledTransaction = transaction;
            } else {
              settledTransaction = result as StatusResponseSuccess;
            }
          } catch {
            await cancel({ transactionId, refno: settledTransaction.refno });
            logger.error(
              `Transaction declined / Transaction ID ${transactionId} authorization cancelled`,
            );
            throw newDatatransError({
              code: `STATUS_${status.toUpperCase()}`,
              message: 'Payment cancelled server-side because of amount missmatch',
            });
          }
          return {
            transactionId: transaction.transactionId,
            settledTransaction,
            arbitraryFields,
            credentials,
          };
        }

        if (
          status === 'initialized' ||
          status === 'challenge_required' ||
          status === 'challenge_ongoing' ||
          status === 'transmitted'
        ) {
          logger.error(`Transaction ID ${transactionId} in transit with status ${status}`);
          throw newDatatransError({
            code: `STATUS_${status.toUpperCase()}`,
            message: 'Transaction status invalid for checkout',
          });
        }
        return false;
      },
    };

    return adapterActions;
  },
};
