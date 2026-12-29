import { useIntl } from 'react-intl';
import CSVImportForm from '../../common/components/CSVImportForm';
import useApp from '../../common/hooks/useApp';
import {
  buildBundleHeaders,
  buildPriceHeaders,
  buildProductHeaders,
  buildVariationHeaders,
  buildVariationOptionsHeaders,
  PRODUCT_CSV_SCHEMA,
} from '../hooks/useProductExport';
import { ProductImportPayload } from '../types';

const ProductImportForm = ({
  onImport,
}: {
  onImport: (files: ProductImportPayload) => Promise<void>;
}) => {
  const { formatMessage } = useIntl();
  const { languageDialectList } = useApp();
  const locales = languageDialectList?.map((l) => l.isoCode) || [];

  return (
    <CSVImportForm<ProductImportPayload>
      title={formatMessage({
        id: 'products_import_title',
        defaultMessage: 'Import Products',
      })}
      description={formatMessage({
        id: 'product_import_description',
        defaultMessage:
          'Select your products CSV and optional CSV files, then click Import.',
      })}
      files={[
        {
          key: 'productsCSV',
          label: formatMessage({
            id: 'product_csv_file',
            defaultMessage: 'Products CSV',
          }),
          requiredFields: PRODUCT_CSV_SCHEMA.base,
          templateHeaders: buildProductHeaders(locales),
        },
        {
          key: 'pricesCSV',
          label: formatMessage({
            id: 'product_price_csv_file',
            defaultMessage: 'Product prices CSV (Optional)',
          }),
          requiredFields: PRODUCT_CSV_SCHEMA.priceFields,
          templateHeaders: buildPriceHeaders(),
          optional: true,
        },
        {
          key: 'bundleItemsCSV',
          label: formatMessage({
            id: 'product_bundle_item_csv_file',
            defaultMessage: 'Product bundle items CSV (Optional)',
          }),
          requiredFields: PRODUCT_CSV_SCHEMA.bundleItemHeaders,
          templateHeaders: buildBundleHeaders(),
          optional: true,
        },
        {
          key: 'variationsCSV',
          label: formatMessage({
            id: 'product_variations_csv_file',
            defaultMessage: 'Product variations CSV (Optional)',
          }),
          requiredFields: PRODUCT_CSV_SCHEMA.variationItemHeaders,
          templateHeaders: buildVariationHeaders(locales),
          optional: true,
        },
        {
          key: 'variationOptionsCSV',
          label: formatMessage({
            id: 'product_variation_options_csv_file',
            defaultMessage: 'Product variation options CSV (Optional)',
          }),
          requiredFields: PRODUCT_CSV_SCHEMA.variationOptionItemHeaders,
          templateHeaders: buildVariationOptionsHeaders(locales),
          optional: true,
        },
      ]}
      getReadyMessage={(rows) =>
        formatMessage(
          {
            id: 'ready_to_import',
            defaultMessage:
              'Ready to import {products, plural, one {# product} other {# products}}{prices, plural, =0 {} one {, # price} other {, # prices}}{bundleItems, plural, =0 {} one {, # bundle item} other {, # bundle items}}{variations, plural, =0 {} one {, # variation} other {, # variations}}{variationOptions, plural, =0 {} one {, # variation option} other {, # variation options}}.',
          },
          {
            products: rows.productsCSV,
            prices: rows.pricesCSV,
            bundleItems: rows.bundleItemsCSV,
            variations: rows.variationsCSV,
            variationOptions: rows.variationOptionsCSV,
          },
        )
      }
      onImport={onImport}
    />
  );
};

export default ProductImportForm;
