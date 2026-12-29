import Badge from '@/components/ui/Badge';
import generateUniqueId from '../../common/utils/getUniqueId';
import SortableLinkRow from './SortableLinkRow';

const AssortmentProductListItem = ({ link, onDelete, id }) => {
  const { _id, product, tags } = link;

  return (
    <SortableLinkRow
      id={id}
      href={`/products?slug=${generateUniqueId(product)}`}
      onDelete={() => onDelete(_id)}
    >
      <div className="min-w-0 flex-auto">
        <h3 className="text-lg text-text-secondary">{product?.texts?.title}</h3>
        <p className="text-xs text-text-secondary">
          {product?.texts?.subtitle}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {(tags || []).map((tag) => (
          <Badge text={tag} color="cyan" key={tag} />
        ))}
      </div>
    </SortableLinkRow>
  );
};

export default AssortmentProductListItem;
