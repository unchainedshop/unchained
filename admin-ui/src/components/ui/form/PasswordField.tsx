import clsx from 'clsx';
import { useState } from 'react';
import { useIntl } from 'react-intl';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';

import TextField from './TextField';

const PasswordField = ({ autoComplete = 'on', ...props }: any) => {
  const { formatMessage } = useIntl();
  const [isPasswordVisible, setPasswordVisible] = useState(false);
  const Icon = isPasswordVisible ? EyeIcon : EyeSlashIcon;

  return (
    <div className={clsx('relative', props.className)}>
      <TextField
        {...{
          autoComplete: autoComplete || 'on',
          name: 'password',
          ...props,
          type: isPasswordVisible ? 'text' : 'password',
        }}
      />
      <button
        type="button"
        aria-label={formatMessage({
          id: 'show_password',
          defaultMessage: 'Show password',
        })}
        aria-pressed={isPasswordVisible}
        className="absolute right-3 block translate-y-[-137%] rounded-sm text-text-secondary focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
        onClick={() => setPasswordVisible(!isPasswordVisible)}
      >
        <Icon className="h-6 w-6" aria-hidden="true" />
      </button>
    </div>
  );
};

export default PasswordField;
