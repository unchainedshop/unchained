import React from 'react';
import { IRoleAction } from '../../../gql/types';

import { useIntl } from 'react-intl';
import Button from '@/components/ui/Button';
import useAuth from '../../Auth/useAuth';
import useModal from '../../modal/hooks/useModal';
import { useCSVImport } from '../../common/hooks/useCSVImport';
import usePrepareProductImport, {
  validateProduct,
} from '../hooks/usePrepareProductImport';
import ImportResultMessage from '../../modal/components/ImportResultMessage';
import ProductImportForm from './ProductImportForm';
import { ProductImportPayload } from '../types';
import { toast } from 'react-toastify';

const ProductImport = () => {
  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const { setModal } = useModal();
  const { prepareProductImport } = usePrepareProductImport();

  const { canImport, isImporting, importItems } =
    useCSVImport<ProductImportPayload>({
      validate: validateProduct,
      process: prepareProductImport,
    });

  if (!canImport || !hasRole(IRoleAction.ManageProducts)) return null;

  const handleOpenImport = () => {
    setModal(
      <ProductImportForm
        onImport={async (normalizedProducts) => {
          const result = await importItems(normalizedProducts);
          setModal(null);
          toast(<ImportResultMessage result={result} />);
        }}
      />,
    );
  };

  return (
    <>
      <Button
        onClick={handleOpenImport}
        disabled={isImporting}
        variant="secondary"
        text={
          isImporting
            ? formatMessage({ id: 'importing', defaultMessage: 'Importing...' })
            : formatMessage({ id: 'import', defaultMessage: 'Import' })
        }
      />
    </>
  );
};

export default ProductImport;
