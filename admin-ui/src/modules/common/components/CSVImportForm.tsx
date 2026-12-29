import { useRef, useState, type ChangeEvent } from 'react';
import { useIntl } from 'react-intl';
import Button from '@/components/ui/Button';
import { CSVRow, downloadCSV, parseCSVFile } from '../utils/csvUtils';
import ModalTitle from '../../modal/components/ModalTitle';

export interface CSVImportFile<Key> {
  key: Key;
  label: string;
  requiredFields: string[];
  templateHeaders: string[];
  /** Optional files can be added once all mandatory files are selected. */
  optional?: boolean;
}

interface CSVImportFormProps<Payload> {
  title: string;
  description: string;
  files: CSVImportFile<keyof Payload & string>[];
  getReadyMessage: (rowCounts: Record<keyof Payload, number>) => string;
  onImport: (payload: Payload) => Promise<void>;
}

const CSVImportForm = <Payload extends { [Key in keyof Payload]: CSVRow[] }>({
  title,
  description,
  files,
  getReadyMessage,
  onImport,
}: CSVImportFormProps<Payload>) => {
  type Key = keyof Payload & string;

  const { formatMessage } = useIntl();
  const inputRefs = useRef<Partial<Record<Key, HTMLInputElement>>>({});
  const [isImporting, setIsImporting] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [payload, setPayload] = useState(
    () => Object.fromEntries(files.map(({ key }) => [key, []])) as Payload,
  );

  const isReady = files.every(
    ({ key, optional }) => optional || payload[key].length > 0,
  );
  const hasErrors = Object.values(errors).some(Boolean);

  const validate = (
    { key, requiredFields }: CSVImportFile<Key>,
    rows: CSVRow[],
  ) => {
    if (!rows.length) return false;
    const missing = requiredFields.filter((field) => !(field in rows[0]));
    setErrors((prev) => ({
      ...prev,
      [key]: missing.length
        ? formatMessage(
            {
              id: 'csv_missing_fields',
              defaultMessage: 'Missing required columns: {fields}',
            },
            { fields: missing.join(', ') },
          )
        : undefined,
    }));
    return !missing.length;
  };

  const handleFileChange = async (
    { target }: ChangeEvent<HTMLInputElement>,
    file: CSVImportFile<Key>,
  ) => {
    const selectedFile = target.files?.[0];
    if (selectedFile) {
      const rows = await parseCSVFile(selectedFile);
      const isValid = validate(file, rows);
      setPayload((prev) => ({ ...prev, [file.key]: isValid ? rows : [] }));
    }
    // allows to select the same file again after it was corrected
    target.value = '';
  };

  const handleImport = async () => {
    setIsImporting(true);
    try {
      await onImport(payload);
    } catch (error) {
      console.error(`${title}:`, error);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="px-8 text-center">
        <ModalTitle className="text-lg font-semibold text-text-primary">
          {title}
        </ModalTitle>
        <p className="mt-2 text-sm text-text-secondary">{description}</p>
      </div>

      {files.map((file) => {
        const { key, label, optional, templateHeaders } = file;
        return (
          <div key={key} className="flex flex-col gap-2">
            <input
              ref={(element) => {
                inputRefs.current[key] = element;
              }}
              type="file"
              accept=".csv"
              aria-label={label}
              onChange={(event) => handleFileChange(event, file)}
              className="hidden"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                text={
                  payload[key].length
                    ? formatMessage(
                        {
                          id: 'csv_file_selected',
                          defaultMessage: '{label} selected',
                        },
                        { label },
                      )
                    : formatMessage(
                        {
                          id: 'select_csv_file',
                          defaultMessage: 'Select {label}',
                        },
                        { label },
                      )
                }
                onClick={() => inputRefs.current[key]?.click()}
                variant="secondary"
                className="flex-1"
                disabled={isImporting || (!isReady && optional)}
              />
              <button
                type="button"
                className="rounded-sm text-xs text-text-secondary underline hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
                title={formatMessage({
                  id: 'download_csv_template_hint',
                  defaultMessage:
                    'Download a CSV template with required columns',
                })}
                onClick={() =>
                  downloadCSV(templateHeaders.join(','), `${key}_template.csv`)
                }
              >
                {formatMessage({
                  id: 'download_csv_template',
                  defaultMessage: 'Download template',
                })}
              </button>
            </div>
            {errors[key] && (
              <p role="alert" className="text-xs text-danger">
                ⚠ {errors[key]}
              </p>
            )}
          </div>
        );
      })}

      <Button
        text={
          isImporting
            ? formatMessage({ id: 'importing', defaultMessage: 'Importing...' })
            : formatMessage({ id: 'import', defaultMessage: 'Import' })
        }
        onClick={handleImport}
        disabled={!isReady || hasErrors}
        loading={isImporting}
        fullWidth
      />

      {isReady && !hasErrors && (
        <p className="text-center text-xs text-text-muted">
          {getReadyMessage(
            Object.fromEntries(
              files.map(({ key }) => [key, payload[key].length]),
            ) as Record<keyof Payload, number>,
          )}
        </p>
      )}
    </div>
  );
};

export default CSVImportForm;
