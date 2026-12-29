import { useIntl } from 'react-intl';
import CSVImportForm from '../../common/components/CSVImportForm';
import useApp from '../../common/hooks/useApp';
import {
  ASSORTMENT_CSV_SCHEMA,
  buildAssortmentChildrenHeaders,
  buildAssortmentFilterHeaders,
  buildAssortmentHeaders,
  buildAssortmentProductHeaders,
} from '../hooks/useAssortmentExport';
import { AssortmentImportPayload } from '../types';

const AssortmentImportForm = ({
  onImport,
}: {
  onImport: (files: AssortmentImportPayload) => Promise<void>;
}) => {
  const { formatMessage } = useIntl();
  const { languageDialectList } = useApp();
  const locales = languageDialectList?.map((l) => l.isoCode) || [];

  return (
    <CSVImportForm<AssortmentImportPayload>
      title={formatMessage({
        id: 'assortments_import_title',
        defaultMessage: 'Import Assortments',
      })}
      description={formatMessage({
        id: 'assortment_import_description',
        defaultMessage:
          'Select your assortments CSV and optional related CSV files, then click Import.',
      })}
      files={[
        {
          key: 'assortmentCSV',
          label: formatMessage({
            id: 'assortment_csv_file',
            defaultMessage: 'Assortments CSV',
          }),
          requiredFields: ASSORTMENT_CSV_SCHEMA.base,
          templateHeaders: buildAssortmentHeaders(locales),
        },
        {
          key: 'assortmentProductsCSV',
          label: formatMessage({
            id: 'assortment_products_csv_file',
            defaultMessage: 'Assortment products CSV (Optional)',
          }),
          requiredFields: ASSORTMENT_CSV_SCHEMA.assortmentProductFields,
          templateHeaders: buildAssortmentProductHeaders(),
          optional: true,
        },
        {
          key: 'assortmentChildrenCSV',
          label: formatMessage({
            id: 'assortment_children_csv_file',
            defaultMessage: 'Assortment children CSV (Optional)',
          }),
          requiredFields: ASSORTMENT_CSV_SCHEMA.assortmentChildrenFields,
          templateHeaders: buildAssortmentChildrenHeaders(),
          optional: true,
        },
        {
          key: 'assortmentFiltersCSV',
          label: formatMessage({
            id: 'assortment_filters_csv_file',
            defaultMessage: 'Assortment filters CSV (Optional)',
          }),
          requiredFields: ASSORTMENT_CSV_SCHEMA.assortmentFilterFields,
          templateHeaders: buildAssortmentFilterHeaders(),
          optional: true,
        },
      ]}
      getReadyMessage={(rows) =>
        formatMessage(
          {
            id: 'ready_to_import_assortments',
            defaultMessage:
              'Ready to import {assortments, plural, one {# assortment} other {# assortments}}{products, plural, =0 {} one {, # product} other {, # products}}{children, plural, =0 {} one {, # child} other {, # children}}{filters, plural, =0 {} one {, # filter} other {, # filters}}.',
          },
          {
            assortments: rows.assortmentCSV,
            products: rows.assortmentProductsCSV,
            children: rows.assortmentChildrenCSV,
            filters: rows.assortmentFiltersCSV,
          },
        )
      }
      onImport={onImport}
    />
  );
};

export default AssortmentImportForm;
