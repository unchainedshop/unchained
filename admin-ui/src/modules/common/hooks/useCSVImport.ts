import { useState } from 'react';
import { useIntl } from 'react-intl';
import useAddWork from '../../work/hooks/useAddWork';
import useAuth from '../../Auth/useAuth';
import { IRoleAction, IWorkType } from '../../../gql/types';

export interface ImportResult {
  success: number;
  errors: string[];
}
const BATCH_SIZE = 100;
export interface UseImportOptions<T> {
  validate: (items: T, intl: any) => string[];
  process: (
    item: T,
  ) => Promise<{ entity: string; operation: string; payload: any }[]>;
}

export const useCSVImport = <T>({ validate, process }: UseImportOptions<T>) => {
  const { addWork } = useAddWork();
  const { hasRole } = useAuth();
  const [isImporting, setIsImporting] = useState(false);
  const intl = useIntl();
  const importItems = async (items: T): Promise<ImportResult> => {
    const errors = validate(items, intl);
    if (errors.length) return { success: 0, errors };

    const result: ImportResult = { success: 0, errors: [] };
    setIsImporting(true);
    try {
      const events = await process(items);
      for (let i = 0; i < events.length; i += BATCH_SIZE) {
        const batch = events.slice(i, i + BATCH_SIZE);
        try {
          await addWork({
            type: IWorkType.BulkImport,
            input: {
              createShouldUpsertIfIDExists: true,
              events: batch,
            },
            retries: 0,
          });
          result.success += batch.length;
        } catch (batchErr: any) {
          result.errors.push(
            `Batch starting at index ${i} failed: ${batchErr.message}`,
          );
        }
      }
    } catch (err: any) {
      result.errors.push(err.message || 'Unknown error');
    } finally {
      setIsImporting(false);
    }
    return result;
  };

  // imports run as work, which the API only accepts with this permission
  const canImport = hasRole(IRoleAction.ManageWorker);

  return { canImport, isImporting, importItems };
};
