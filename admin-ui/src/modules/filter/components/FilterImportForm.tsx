import { useIntl } from 'react-intl';
import CSVImportForm from '../../common/components/CSVImportForm';
import useApp from '../../common/hooks/useApp';
import {
  buildFilterHeaders,
  buildFilterOptionHeaders,
  FILTER_CSV_SCHEMA,
} from '../hooks/useFilterExport';
import { FilterImportPayload } from '../types';

const FilterImportForm = ({
  onImport,
}: {
  onImport: (files: FilterImportPayload) => Promise<void>;
}) => {
  const { formatMessage } = useIntl();
  const { languageDialectList } = useApp();
  const locales = languageDialectList?.map((l) => l.isoCode) || [];

  return (
    <CSVImportForm<FilterImportPayload>
      title={formatMessage({
        id: 'filter_import_title',
        defaultMessage: 'Import Filters',
      })}
      description={formatMessage({
        id: 'filter_import_description',
        defaultMessage:
          'Select your filters CSV and optional filter options CSV, then click Import.',
      })}
      files={[
        {
          key: 'filtersCSV',
          label: formatMessage({
            id: 'filters_csv_file',
            defaultMessage: 'Filters CSV',
          }),
          requiredFields: FILTER_CSV_SCHEMA.filterFields,
          templateHeaders: buildFilterHeaders(locales),
        },
        {
          key: 'optionsCSV',
          label: formatMessage({
            id: 'filter_options_csv_file',
            defaultMessage: 'Filter options CSV (Optional)',
          }),
          requiredFields: FILTER_CSV_SCHEMA.optionFields,
          templateHeaders: buildFilterOptionHeaders(locales),
          optional: true,
        },
      ]}
      getReadyMessage={(rows) =>
        formatMessage(
          {
            id: 'ready_to_import_filters',
            defaultMessage:
              'Ready to import {filters, plural, one {# filter} other {# filters}}{options, plural, =0 {} one {, # option} other {, # options}}.',
          },
          { filters: rows.filtersCSV, options: rows.optionsCSV },
        )
      }
      onImport={onImport}
    />
  );
};

export default FilterImportForm;
