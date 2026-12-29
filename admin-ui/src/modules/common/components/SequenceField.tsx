import { useIntl } from 'react-intl';

interface SequenceFieldProps {
  id: string;
  sequence?: number;
  disabled?: boolean;
  onChange: (sequence: number) => Promise<unknown>;
}

/** Sort position in the header of a detail page, saved when the field is left. */
const SequenceField = ({
  id,
  sequence,
  disabled = false,
  onChange,
}: SequenceFieldProps) => {
  const { formatMessage } = useIntl();

  return (
    <div className="inline-flex h-[38px] items-center gap-2 rounded-md bg-surface px-4 py-2 text-sm font-medium shadow-sm">
      <label htmlFor={id} className="text-text-secondary">
        {formatMessage({ id: 'sequence', defaultMessage: 'Display Order' })}
      </label>
      <input
        id={id}
        type="number"
        disabled={disabled}
        className="w-16 rounded border border-border-default bg-transparent px-2 py-1 text-center text-sm font-semibold text-text-primary focus:border-transparent focus:outline-hidden focus:ring-2 focus:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50"
        defaultValue={sequence}
        onBlur={(event) => {
          if (event.target.value) onChange(parseInt(event.target.value, 10));
        }}
      />
    </div>
  );
};

export default SequenceField;
