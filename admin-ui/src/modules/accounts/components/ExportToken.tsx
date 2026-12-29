import { LinkIcon } from '@heroicons/react/24/outline';
import { useState } from 'react';
import { useIntl } from 'react-intl';
import Button from '@/components/ui/Button';
import useExportToken from '../../product/hooks/useExportToken';
import ExportTokenForm from './ExportTokenForm';

const ExportToken = ({ tokenId, tokenStatus, addresses = [] }) => {
  const { exportToken } = useExportToken();
  const { formatMessage } = useIntl();
  const [showModal, setShowModal] = useState(false);

  const onSubmit = async (recipientWalletAddress) => {
    await exportToken({
      tokenId,
      recipientWalletAddress,
    });
    setShowModal(false);
  };

  return (
    <>
      <ExportTokenForm
        isOpen={showModal}
        cancel={() => setShowModal(false)}
        onExport={onSubmit}
        addresses={addresses}
      />
      {tokenStatus !== 'DECENTRALIZED' && (
        <Button
          icon={<LinkIcon className="h-5 w-5" />}
          disabled={tokenStatus === 'EXPORTING'}
          onClick={() => setShowModal(true)}
          text={
            tokenStatus === 'CENTRALIZED'
              ? formatMessage({ id: 'export', defaultMessage: `Export` })
              : formatMessage({
                  id: 'exporting',
                  defaultMessage: 'Exporting...',
                })
          }
        />
      )}
    </>
  );
};

export default ExportToken;
