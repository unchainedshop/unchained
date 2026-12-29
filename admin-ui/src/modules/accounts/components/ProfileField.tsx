import type { ReactNode } from 'react';

/** A labelled value of the profile, shows the input instead while it is edited. */
const ProfileField = ({
  label,
  isEdit,
  input,
  className,
  children,
}: {
  label: string;
  isEdit: boolean;
  input: ReactNode;
  className?: string;
  children?: ReactNode;
}) => (
  <div className={className}>
    {!isEdit && <span className="text-sm text-text-muted">{label}</span>}
    <div className="mt-1 flex text-sm text-text-primary sm:mt-0">
      {isEdit ? input : <span className="grow">{children}</span>}
    </div>
  </div>
);

export default ProfileField;
