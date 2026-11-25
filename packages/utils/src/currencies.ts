const ISO_MINOR_UNITS: Record<string, number> = {
  BIF: 0,
  CLP: 0,
  DJF: 0,
  GNF: 0,
  ISK: 0,
  JPY: 0,
  KMF: 0,
  KRW: 0,
  PYG: 0,
  RWF: 0,
  UGX: 0,
  VND: 0,
  VUV: 0,
  XAF: 0,
  XOF: 0,
  XPF: 0,
  BHD: 3,
  IQD: 3,
  JOD: 3,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  TND: 3,
};

const isoCurrencyCodes = new Set(Intl.supportedValuesOf('currency'));

export const currencyDecimals = (decimals?: number | null) => Math.min(decimals ?? 2, 9);

export const isoCurrencyDecimals = (isoCode: string) => {
  const code = isoCode.toUpperCase();
  if (!isoCurrencyCodes.has(code)) return undefined;
  return ISO_MINOR_UNITS[code] ?? 2;
};

export const scaleAmount = (amount: number, fromDecimals: number, toDecimals: number) =>
  Math.round(
    toDecimals >= fromDecimals
      ? amount * 10 ** (toDecimals - fromDecimals)
      : amount / 10 ** (fromDecimals - toDecimals),
  );

export const formatAmount = ({
  amount,
  currencyCode,
  decimals,
  locale,
  currencyDisplay,
}: {
  amount: number;
  currencyCode: string;
  decimals: number;
  locale?: Intl.Locale | string;
  currencyDisplay?: Intl.NumberFormatOptions['currencyDisplay'];
}) => {
  const value = amount / 10 ** decimals;
  const digits = { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
  try {
    return new Intl.NumberFormat(locale?.toString(), {
      style: 'currency',
      currency: currencyCode,
      currencyDisplay,
      ...digits,
    }).format(value);
  } catch {
    return `${currencyCode} ${new Intl.NumberFormat(locale?.toString(), digits).format(value)}`;
  }
};
