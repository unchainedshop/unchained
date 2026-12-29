import React from 'react';
import Link from 'next/link';
import { useIntl } from 'react-intl';
import { useFormatPrice } from '../../../common/utils/utils';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import generateUniqueId from '../../../common/utils/getUniqueId';
import { ProductStatusBadge } from '../../../product/components/ProductStatusBadge';

interface ProductListItemProps {
  product: any;
}

const CopilotProductListItem: React.FC<ProductListItemProps> = ({
  product,
}) => {
  const { formatMessage } = useIntl();
  const { formatPrice } = useFormatPrice();
  const { texts, media, catalogPrice, commerce } = product;
  const text = texts?.[0] ?? texts ?? {};

  // Get price from either catalogPrice or commerce.pricing
  const price = catalogPrice || commerce?.pricing?.[0];

  return (
    <div
      className="gap-3 my-5 bg-surface rounded-lg shadow-md border border-border-default overflow-hidden hover:shadow-md transition-shadow duration-200"
      style={{
        display: 'grid',
        gridTemplateRows: 'subgrid',
        gridRow: 'span 6',
      }}
    >
      <div className="aspect-square bg-surface relative">
        {media?.length ? (
          <ImageWithFallback
            src={media[0]?.file?.url}
            alt={text?.title}
            className="w-full h-full object-contain p-4"
            width={300}
            height={300}
          />
        ) : (
          <div className="flex items-center justify-center h-full text-slate-400">
            <div className="text-center">
              <div className="text-6xl mb-2">📦</div>
              <div className="text-sm">
                {formatMessage({ id: 'no_image', defaultMessage: 'No image' })}
              </div>
            </div>
          </div>
        )}
      </div>
      <h3 className="text-sm font-medium text-text-primary px-4 line-clamp-2">
        {text.title}
      </h3>
      <div className="px-4 flex items-center gap-2">
        <ProductStatusBadge status={product?.status} />
        <span className="text-xs text-text-secondary bg-surface-subtle px-2 py-1 rounded">
          {(product.__typename || product.type || 'SimpleProduct').replace(
            'Product',
            '',
          ) || 'Simple'}
        </span>
      </div>
      <p className="text-sm text-text-secondary px-4">
        {price ? (
          <>{formatPrice(price)}</>
        ) : (
          <span className="text-slate-400">
            {formatMessage({
              id: 'product_no_price',
              defaultMessage: 'No price',
            })}
          </span>
        )}
      </p>
      <p className="text-xs text-text-muted px-4">{product._id}</p>
      <div className="border-t border-border-subtle">
        <Link
          href={`/products?slug=${generateUniqueId(product)}`}
          className="block text-center text-sm text-text-primary hover:text-slate-800 dark:hover:text-slate-300 py-3"
        >
          {formatMessage({ id: 'edit', defaultMessage: 'Edit' })}
        </Link>
      </div>
    </div>
  );
};

export default CopilotProductListItem;
