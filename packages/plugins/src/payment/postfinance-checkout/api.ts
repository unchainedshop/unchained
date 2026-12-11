import { PostFinanceApiClient } from './api-client.ts';
import {
  type Transaction,
  type TransactionCreate,
  type TransactionCompletion,
  type Token,
  type RefundCreate,
  RefundType,
} from './api-types.ts';

const configuredSpaceId = () => parseInt(process.env.PFCHECKOUT_SPACE_ID as string, 10);

const getApiClient = () =>
  new PostFinanceApiClient({
    spaceId: configuredSpaceId(),
    userId: parseInt(process.env.PFCHECKOUT_USER_ID as string, 10),
    apiSecret: process.env.PFCHECKOUT_SECRET as string,
  });

export const getTransaction = async (transactionId: string): Promise<Transaction> => {
  const client = getApiClient();
  return client.get<Transaction>(`/transaction/read?spaceId=${configuredSpaceId()}&id=${transactionId}`);
};

export const getTransactionCompletion = async (id: string): Promise<TransactionCompletion> => {
  const client = getApiClient();
  return client.get<TransactionCompletion>(
    `/transaction-completion/read?spaceId=${configuredSpaceId()}&id=${id}`,
  );
};

export const getToken = async (spaceId: number, tokenId: number): Promise<Token> => {
  const client = getApiClient();
  return client.get<Token>(`/token/read?spaceId=${spaceId || configuredSpaceId()}&id=${tokenId}`);
};

export const createTransaction = async (transaction: TransactionCreate): Promise<number | null> => {
  const client = getApiClient();
  const result = await client.post<Transaction>(
    `/transaction/create?spaceId=${configuredSpaceId()}`,
    transaction,
  );
  return result.id || null;
};

export const voidTransaction = async (transactionId: string): Promise<boolean> => {
  const client = getApiClient();
  try {
    await client.post(
      `/transaction-void/voidOnline?spaceId=${configuredSpaceId()}&id=${transactionId}`,
      {},
    );
    return true;
  } catch {
    return false;
  }
};

export const refundTransaction = async (transactionId: string, amount: number): Promise<boolean> => {
  const client = getApiClient();
  const refund: RefundCreate = {
    transaction: parseInt(transactionId, 10),
    externalId: `refund-${transactionId}`,
    amount,
    type: RefundType.MERCHANT_INITIATED_ONLINE,
  };
  try {
    await client.post(`/refund/refund?spaceId=${configuredSpaceId()}`, refund);
    return true;
  } catch {
    return false;
  }
};

export const confirmDeferredTransaction = async (transactionId: string): Promise<boolean> => {
  const client = getApiClient();
  try {
    await client.post(
      `/transaction-completion/completeOnline?spaceId=${configuredSpaceId()}&transactionId=${transactionId}`,
      {},
    );
    return true;
  } catch {
    return false;
  }
};

export const getPaymentPageUrl = async (transactionId: number): Promise<string> => {
  const client = getApiClient();
  const result = await client.get<string>(
    `/transaction-payment-page/payment-page-url?spaceId=${configuredSpaceId()}&id=${transactionId}`,
  );
  return result;
};

export const getLightboxJavascriptUrl = async (transactionId: number): Promise<string> => {
  const client = getApiClient();
  const result = await client.get<string>(
    `/transaction-lightbox/javascript-url?spaceId=${configuredSpaceId()}&id=${transactionId}`,
  );
  return result;
};

export const getIframeJavascriptUrl = async (transactionId: number): Promise<string> => {
  const client = getApiClient();
  const result = await client.get<string>(
    `/transaction-iframe/javascript-url?spaceId=${configuredSpaceId()}&id=${transactionId}`,
  );
  return result;
};
