import { useIntl } from 'react-intl';
import useModal from '../../../modules/modal/hooks/useModal';

import Badge from '../Badge';
import TagListForm from './TagListForm';

const TagList = ({
  defaultValue,
  onSubmit,
  enableEdit,
  availableTagOptions = [],
}) => {
  const { formatMessage } = useIntl();
  const { setModal } = useModal();

  return (
    <div className="flex items-center mr-auto gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {defaultValue?.length ? (
          defaultValue.map((tag, key) => (
            <span key={`${tag}${key + 1}`}>
              <Badge text={tag} color="sky" />
            </span>
          ))
        ) : (
          <span>
            <Badge
              text={formatMessage({ id: 'no_tag', defaultMessage: 'No Tag' })}
              color="slate"
            />
          </span>
        )}
      </div>
      {enableEdit && (
        <button
          id="add_tag"
          type="button"
          className="rounded-sm hover:shadow-sm px-3 py-2 text-xs inline-flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface border-transparent border-1 hover:border-border-default transition-colors focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
          onClick={() =>
            setModal(
              <TagListForm
                tags={defaultValue || []}
                onCancel={() => setModal('')}
                onSubmit={onSubmit}
                selectOptions={availableTagOptions}
              />,
            )
          }
        >
          {formatMessage({
            id: 'edit_tags',
            defaultMessage: 'Edit tags',
          })}
        </button>
      )}
    </div>
  );
};

export default TagList;
