import clsx from 'clsx';
import type { ReactNode } from 'react';

interface DetailFieldProps {
  label: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** A labelled value of a detail page, to be used inside of a `<dl>`. */
const DetailField = ({ label, className, children }: DetailFieldProps) => (
  <div className={clsx('border-t border-border-default pt-4', className)}>
    <dt className="font-medium text-text-primary">{label}</dt>
    <dd className="mt-2 space-y-2 text-sm text-text-secondary">{children}</dd>
  </div>
);

export default DetailField;
