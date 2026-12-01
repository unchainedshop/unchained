import { SaferpayClient } from './api/SaferpayClient.ts';

export { SaferpayClient };

export const createSaferpayClient = () => {
  const {
    SAFERPAY_BASE_URL = 'https://test.saferpay.com/api',
    SAFERPAY_CUSTOMER_ID,
    SAFERPAY_API_USER,
    SAFERPAY_API_PASSWORD,
    SAFERPAY_USER,
    SAFERPAY_PW,
  } = process.env;
  const user = SAFERPAY_API_USER || SAFERPAY_USER;
  const password = SAFERPAY_API_PASSWORD || SAFERPAY_PW;
  if (!SAFERPAY_CUSTOMER_ID || !user || !password) throw new Error('Credentials not Set');
  return new SaferpayClient(SAFERPAY_BASE_URL, SAFERPAY_CUSTOMER_ID, user, password);
};

export type {
  PaymentPageInitializeInput,
  PaymentPageInitializeResponse,
} from './models/PaymentPageInitialize.ts';
export type { PaymentPageAssertInput, PaymentPageAssertResponse } from './models/PaymentPageAssert.ts';
export type { TransactionCancelInput, TransactionCancelResponse } from './models/TransactionCancel.ts';
