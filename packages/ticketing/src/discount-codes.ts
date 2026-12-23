import { createHmac, randomBytes } from 'node:crypto';
import { timingSafeStringEqual } from '@unchainedshop/utils';

export interface DiscountCodeHandlers {
  generate: (amount: number, currencyCode?: string) => Promise<string>;
  verify: (code: string, currencyCode?: string) => Promise<number | null>;
}

// The currencies module stores iso codes upper-cased; crypto symbols may exceed three characters.
const CURRENCY_CODE = /^[A-Z0-9]{2,16}$/;
const V1_FORMAT = /^v1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/;
const BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const V2_FORMAT = /^[0-9A-HJKMNP-TV-Z]{1,6}(-[0-9A-HJKMNP-TV-Z]{1,6})*$/;
const NONCE_BYTES = 8;
const MAC_BYTES = 12;

const toBase32 = (bytes: Buffer) => {
  let value = 0;
  let bits = 0;
  let text = '';
  for (const byte of bytes) {
    value = ((value & 31) << 8) | byte;
    bits += 8;
    for (; bits >= 5; bits -= 5) text += BASE32[(value >>> (bits - 5)) & 31];
  }
  if (bits) text += BASE32[(value << (5 - bits)) & 31];
  return text.match(/.{1,6}/g)!.join('-');
};

const fromBase32 = (code: string) => {
  let value = 0;
  let bits = 0;
  const bytes: number[] = [];
  for (const char of code.replaceAll('-', '')) {
    value = ((value & 127) << 5) | BASE32.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
    }
  }
  return Buffer.from(bytes);
};

const toVarint = (amount: number) => {
  const bytes: number[] = [];
  let rest = amount;
  for (; rest >= 128; rest = Math.floor(rest / 128)) bytes.push((rest % 128) | 128);
  bytes.push(rest);
  return Buffer.from(bytes);
};

const fromVarint = (bytes: Buffer) => {
  let amount = 0;
  for (let index = 0; index < Math.min(bytes.length, 8); index += 1) {
    amount += (bytes[index] & 127) * 128 ** index;
    if (bytes[index] < 128) return { amount, length: index + 1 };
  }
  return null;
};

export function createDefaultDiscountCodeHandlers(): DiscountCodeHandlers {
  const secret = process.env.DISCOUNT_CODE_SECRET;
  if (!secret) {
    return {
      generate: async () => {
        throw new Error('DISCOUNT_CODE_SECRET is required to issue reimbursement codes');
      },
      verify: async () => null,
    };
  }
  if (!/^[a-f\d]{64}$/i.test(secret)) {
    throw new Error('DISCOUNT_CODE_SECRET must contain exactly 32 bytes encoded as hexadecimal');
  }
  const key = Buffer.from(secret, 'hex');
  const signV1 = (payload: string) =>
    createHmac('sha256', key).update(`v1.${payload}`).digest('base64url');
  const encodeV2 = (amount: number, currency: string, nonce: Buffer) => {
    const body = Buffer.concat([toVarint(amount), Buffer.from(currency, 'latin1'), nonce]);
    const mac = createHmac('sha256', key).update('v2').update(body).digest().subarray(0, MAC_BYTES);
    return toBase32(Buffer.concat([body, mac]));
  };

  const verifyV1 = async (code: string) => {
    const [, payload, signature] = V1_FORMAT.exec(code)!;
    // Comparing with the canonical encoding also rejects alternative encodings of one
    // signature, which would otherwise create separate usage balances for a voucher.
    if (!(await timingSafeStringEqual(signV1(payload), signature))) return null;
    try {
      const [amount, currency, nonce] = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (!/^[a-f\d]{32}$/.test(nonce)) return null;
      return { amount, currency };
    } catch {
      return null;
    }
  };

  const verifyV2 = async (code: string) => {
    if (!V2_FORMAT.test(code)) return null;
    const bytes = fromBase32(code);
    const varint = fromVarint(bytes);
    const nonceStart = bytes.length - NONCE_BYTES - MAC_BYTES;
    if (!varint || nonceStart <= varint.length) return null;
    const currency = bytes.subarray(varint.length, nonceStart).toString('latin1');
    const nonce = bytes.subarray(nonceStart, nonceStart + NONCE_BYTES);
    if (!(await timingSafeStringEqual(encodeV2(varint.amount, currency, nonce), code))) return null;
    return { amount: varint.amount, currency };
  };

  return {
    async generate(amount, currencyCode) {
      if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Invalid reimbursement amount');
      if (!currencyCode || !CURRENCY_CODE.test(currencyCode)) {
        throw new Error('Invalid reimbursement currency');
      }
      return encodeV2(amount, currencyCode, randomBytes(NONCE_BYTES));
    },

    async verify(code, currencyCode) {
      if (typeof code !== 'string' || code.length > 256) return null;
      const voucher = V1_FORMAT.test(code) ? await verifyV1(code) : await verifyV2(code);
      if (!voucher || !Number.isSafeInteger(voucher.amount) || voucher.amount <= 0) return null;
      if (!CURRENCY_CODE.test(voucher.currency)) return null;
      if (currencyCode && voucher.currency !== currencyCode) return null;
      return voucher.amount;
    },
  };
}
