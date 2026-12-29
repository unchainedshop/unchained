import clsx from 'clsx';
import { CommonFieldProps } from '../../modules/forms/hooks/useField';

const JSONView = ({
  value,
  className,
  onChange = () => {},
  rows: defaultRows = 7,
  ...props
}: CommonFieldProps & { rows?: number }) => {
  const lineCount = value ? value.split('\n').length : 1;
  const rows = Math.max(lineCount, defaultRows);

  return (
    <textarea
      className={clsx(
        'bg-surface-input text-text-primary border-transparent border-t border-t-border-subtle resize-y',
        className,
      )}
      value={value}
      onChange={onChange}
      rows={rows}
      {...props}
    />
  );
};

export default JSONView;
