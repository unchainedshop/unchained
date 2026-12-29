import { useCallback } from 'react';
import { useCSVExport } from '../../common/hooks/useCSVExport';

export const PRODUCT_CSV_SCHEMA = {
  base: [
    '_id',
    'sku',
    'baseUnit',
    'sequence',
    'status',
    'tags',
    'updated',
    'published',
    'type',
  ],
  textFields: [
    'title',
    'subtitle',
    'description',
    'vendor',
    'brand',
    'labels',
    'slug',
  ],
  priceFields: [
    'productId',
    'amount',
    'currencyCode',
    'countryCode',
    'isTaxable',
    'isNetPrice',
    'minQuantity',
  ],
  bundleItemHeaders: [
    'productId',
    'bundleItemProductId',
    'quantity',
    'configuration',
  ],
  variationItemHeaders: ['productId', 'variationId', 'key', 'type'],
  variationTextFields: ['title', 'subtitle'],
  variationOptionItemHeaders: ['variationId', 'value'],
  variationOptionTextFields: ['title', 'subtitle'],
};

export const buildProductHeaders = (locales: string[]) => [
  ...PRODUCT_CSV_SCHEMA.base,
  ...locales.flatMap((locale) =>
    PRODUCT_CSV_SCHEMA.textFields.map((field) => `texts.${locale}.${field}`),
  ),
  'supply.weightInGram',
  'supply.heightInMillimeters',
  'supply.lengthInMillimeters',
  'supply.widthInMillimeters',
  'meta',
];

export const buildPriceHeaders = () => [...PRODUCT_CSV_SCHEMA.priceFields];
export const buildBundleHeaders = () => [
  ...PRODUCT_CSV_SCHEMA.bundleItemHeaders,
];
export const buildVariationHeaders = (locales: string[]) => [
  ...PRODUCT_CSV_SCHEMA.variationItemHeaders,
  ...locales.flatMap((locale) =>
    PRODUCT_CSV_SCHEMA.variationTextFields.map(
      (field) => `texts.${locale}.${field}`,
    ),
  ),
];

export const buildVariationOptionsHeaders = (locales: string[]) => [
  ...PRODUCT_CSV_SCHEMA.variationOptionItemHeaders,
  ...locales.flatMap((locale) =>
    PRODUCT_CSV_SCHEMA.variationOptionTextFields.map(
      (field) => `texts.${locale}.${field}`,
    ),
  ),
];

export const useProductExport = () => {
  const { canExport, exportCSV, isExporting } = useCSVExport();

  const exportProducts = useCallback(
    async (data: Record<string, unknown>) => {
      await exportCSV({ type: 'PRODUCTS', ...data });
    },
    [exportCSV],
  );

  return { canExport, exportProducts, isExporting };
};
