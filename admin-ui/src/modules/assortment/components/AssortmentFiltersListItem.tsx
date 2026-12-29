import { useIntl } from 'react-intl';
import Badge from '@/components/ui/Badge';
import SortableLinkRow from './SortableLinkRow';

const AssortmentFiltersListItem = ({ link, onDelete, id }) => {
  const { formatMessage } = useIntl();
  const { _id, filter, tags } = link;

  return (
    <SortableLinkRow
      id={id}
      href={`/filters?filterId=${filter._id}`}
      onDelete={() => onDelete(_id)}
    >
      <div className="basis-20 shrink-0">
        <Badge
          color={filter?.isActive ? 'emerald' : 'slate'}
          text={
            filter?.isActive
              ? formatMessage({ id: 'active', defaultMessage: 'Active' })
              : formatMessage({
                  id: 'inactive',
                  defaultMessage: 'In-Active',
                })
          }
        />
      </div>
      <div className="min-w-0 flex-auto space-y-1">
        <h3 className="text-lg text-text-secondary">
          ({filter?.key}) {filter?.texts?.title}
        </h3>
        <p className="text-xs text-text-secondary">{filter?.texts?.subtitle}</p>
        <Badge color="slate" text={filter?.type} />
      </div>
      <div className="flex flex-wrap gap-2">
        {tags?.map((tag) => (
          <Badge color="slate" text={tag} key={tag} />
        ))}
      </div>
    </SortableLinkRow>
  );
};

export default AssortmentFiltersListItem;
