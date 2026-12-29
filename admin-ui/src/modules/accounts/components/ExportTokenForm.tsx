import { useId, useState } from 'react';
import { useIntl } from 'react-intl';
import Button from '@/components/ui/Button';
import Modal from '../../modal/components/Modal';
import ModalTitle from '../../modal/components/ModalTitle';

const ExportTokenForm = ({ isOpen, addresses, cancel, onExport }) => {
  const [value, setValue] = useState('');
  const id = useId();
  const { formatMessage } = useIntl();

  return (
    <Modal visible={isOpen} onClose={cancel}>
      <ModalTitle>
        {formatMessage({ id: 'export', defaultMessage: 'Export' })}
      </ModalTitle>
      {addresses?.length > 0 && (
        <div className="mt-4 space-y-5">
          {addresses.map(({ address }) => (
            <label
              key={address}
              className="flex items-start gap-3 text-sm font-medium text-text-secondary"
            >
              <input
                type="radio"
                name={`${id}-addresses`}
                value={address}
                checked={value?.toLowerCase() === address?.toLowerCase()}
                onChange={() => setValue(address)}
                className="mt-0.5 h-4 w-4 border-border-default bg-surface text-accent focus:ring-focus-ring"
              />
              <span className="break-all">{address}</span>
            </label>
          ))}
        </div>
      )}

      <label
        htmlFor={`${id}-address`}
        className="mt-4 block text-sm font-medium text-text-secondary"
      >
        {formatMessage({
          id: 'or_manually_enter_address',
          defaultMessage: 'Or enter address manually',
        })}
      </label>
      <input
        type="text"
        id={`${id}-address`}
        name="Address"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="mt-1 block w-full rounded-md border-border-default bg-surface-input text-text-primary shadow-xs placeholder:text-text-muted focus:border-border-default focus:ring-focus-ring sm:text-sm"
        placeholder="0xF5F72AE7fa1fa990ebaF163208Ed7aD6a3f42DEA"
      />

      <div className="mt-6 grid gap-3 sm:grid-flow-row-dense sm:grid-cols-2">
        <Button
          className="sm:col-start-2"
          text={formatMessage({ id: 'export', defaultMessage: 'Export' })}
          onClick={() => onExport(value)}
        />
        <Button
          variant="secondary"
          className="sm:col-start-1"
          text={formatMessage({ id: 'cancel', defaultMessage: 'Cancel' })}
          onClick={cancel}
        />
      </div>
    </Modal>
  );
};

export default ExportTokenForm;
