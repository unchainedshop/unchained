import { useIntl } from 'react-intl';
import SaveAndCancelButtons from '@/components/ui/SaveAndCancelButtons';

/** Heading of a profile section with the buttons that start and end editing. */
const ProfileSection = ({
  title,
  description,
  canEdit,
  isEdit,
  onToggleEdit,
}: {
  title: string;
  description: string;
  canEdit: boolean;
  isEdit: boolean;
  onToggleEdit: () => void;
}) => {
  const { formatMessage } = useIntl();

  return (
    <>
      <div className="space-y-2">
        <h3 className="text-lg text-text-primary">{title}</h3>
        <p className="mt-3 mr-4 text-text-secondary">{description}</p>
      </div>
      {canEdit && (
        <SaveAndCancelButtons
          showSubmit={isEdit}
          onCancel={onToggleEdit}
          cancelText={
            isEdit
              ? formatMessage({ id: 'cancel', defaultMessage: 'Cancel' })
              : formatMessage({
                  id: 'update_profile',
                  defaultMessage: 'Update profile / address',
                })
          }
        />
      )}
    </>
  );
};

export default ProfileSection;
