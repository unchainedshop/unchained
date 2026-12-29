import { useRef } from 'react';
import { useIntl } from 'react-intl';
import { UserCircleIcon } from '@heroicons/react/24/outline';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import useUpdateUserAvatar from '../hooks/useUpdateUserAvatar';

const ProfileAvatar = ({
  userId,
  avatar,
  canUpload,
}: {
  userId: string;
  avatar?: { url?: string };
  canUpload: boolean;
}) => {
  const { formatMessage } = useIntl();
  const { updateUserAvatar } = useUpdateUserAvatar();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const onUpdateAvatar = async ({ target }) => {
    const [file] = target.files;
    await updateUserAvatar({ userId, avatar: file });
  };

  return (
    <div className="py-4 sm:grid sm:py-2">
      <span className="text-sm text-text-muted">
        {formatMessage({ id: 'photo', defaultMessage: 'Photo' })}
      </span>
      <div className="mt-2 flex items-center space-x-5 text-sm sm:col-span-2">
        <span>
          <input
            onChange={onUpdateAvatar}
            multiple={false}
            ref={fileInputRef}
            type="file"
            hidden
          />
          {avatar ? (
            <ImageWithFallback
              key={avatar.url}
              src={avatar.url}
              width={100}
              height={100}
              alt={formatMessage({
                id: 'user_avatar',
                defaultMessage: 'User avatar',
              })}
            />
          ) : (
            <span className="inline-block h-12 w-12 overflow-hidden rounded-full">
              <UserCircleIcon className="h-full w-full text-text-secondary" />
            </span>
          )}
        </span>
        {canUpload && (
          <span className="mt-1 ml-4 flex shrink-0 items-start space-x-4">
            <button
              onClick={() => fileInputRef.current?.click()}
              type="button"
              className="rounded-md border border-border-default bg-surface py-2 px-3 text-sm font-medium leading-4 text-text-secondary shadow-xs hover:bg-surface-raised focus:outline-hidden focus:ring-2 focus:ring-focus-ring focus:ring-offset-2"
            >
              {formatMessage({ id: 'change', defaultMessage: 'Change' })}
            </button>
          </span>
        )}
      </div>
    </div>
  );
};

export default ProfileAvatar;
