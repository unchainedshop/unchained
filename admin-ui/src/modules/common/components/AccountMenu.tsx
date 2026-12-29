import clsx from 'clsx';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import { toast } from 'react-toastify';
import { useApolloClient } from '@apollo/client/react';
import {
  ArrowRightEndOnRectangleIcon,
  UserIcon,
} from '@heroicons/react/24/outline';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import logOut from '../../accounts/hooks/logOut';
import useCurrentUser from '../../accounts/hooks/useCurrentUser';
import formatUsername from '../utils/formatUsername';

/** Link to the own account and the log out button. */
const AccountMenu = ({ narrow = false }: { narrow?: boolean }) => {
  const { formatMessage } = useIntl();
  const { currentUser } = useCurrentUser();
  const apolloClient = useApolloClient();
  const router = useRouter();

  const accountLabel = formatMessage({
    id: 'account',
    defaultMessage: 'Account',
  });
  const logOutLabel = formatMessage({
    id: 'log_out',
    defaultMessage: 'Log out',
  });
  const avatarSize = narrow ? 24 : 32;
  const avatarClassName = narrow ? 'h-6 w-6' : 'h-8 w-8';

  const onLogout = async () => {
    const userName =
      currentUser?.username ||
      currentUser?.profile?.displayName ||
      currentUser?.name ||
      '';
    await logOut(apolloClient, router);
    toast.success(
      formatMessage(
        {
          id: 'goodbye_user',
          defaultMessage: 'See you later, {name}!',
        },
        { name: userName },
      ),
    );
  };

  return (
    <>
      <Link
        href="/account"
        aria-label={narrow ? accountLabel : undefined}
        title={narrow ? accountLabel : undefined}
        className={clsx(
          'flex items-center gap-2 rounded-md text-sm font-medium text-text-secondary transition-colors hover:bg-surface-raised hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-focus-ring',
          narrow ? 'p-2' : 'min-w-0 flex-1 py-2 pr-2',
        )}
      >
        {currentUser?.avatar ? (
          <ImageWithFallback
            src={currentUser.avatar.url}
            width={avatarSize}
            height={avatarSize}
            className={clsx(
              'shrink-0 rounded-full object-cover',
              avatarClassName,
            )}
            alt={formatMessage({
              id: 'user_avatar',
              defaultMessage: 'User avatar',
            })}
          />
        ) : (
          <UserIcon
            className={clsx('shrink-0', avatarClassName)}
            aria-hidden="true"
          />
        )}
        {!narrow && (
          <span className="min-w-0 flex-1 text-text-muted">
            <span className="block">{accountLabel}</span>
            <span className="block truncate text-xs font-normal">
              {formatUsername(currentUser)}
            </span>
          </span>
        )}
      </Link>
      <button
        type="button"
        onClick={onLogout}
        aria-label={logOutLabel}
        title={logOutLabel}
        className="rounded-md p-2 text-text-secondary transition-colors hover:bg-surface-raised hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
      >
        <ArrowRightEndOnRectangleIcon className="h-5 w-5" aria-hidden="true" />
      </button>
    </>
  );
};

export default AccountMenu;
