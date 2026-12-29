import { useIntl } from 'react-intl';
import Badge from '@/components/ui/Badge';
import generateUniqueId from '../../common/utils/getUniqueId';
import SortableLinkRow from './SortableLinkRow';

const AssortmentLinksListItem = ({ link, onDelete, linkId, isParent, id }) => {
  const { formatMessage } = useIntl();

  return (
    <SortableLinkRow
      id={id}
      href={`/assortments?assortmentSlug=${generateUniqueId(link)}`}
      onDelete={() => onDelete(linkId)}
    >
      <Badge
        color="cyan"
        text={
          isParent
            ? formatMessage({ id: 'parent', defaultMessage: 'Parent' })
            : formatMessage({ id: 'descendant', defaultMessage: 'Descendant' })
        }
      />
      <h3 className="text-lg">{link?.texts?.title}</h3>
      {link?.texts?.title && (
        <p className="text-xs text-text-secondary">{link?.texts?.subtitle}</p>
      )}
      {link?.tags && (
        <div className="flex flex-wrap gap-2">
          {link.tags.map((tag) => (
            <Badge
              key={tag}
              text={tag}
              color="blue"
              className="px-3 text-sm font-light capitalize py-0"
            />
          ))}
        </div>
      )}
    </SortableLinkRow>
  );
};

export default AssortmentLinksListItem;
