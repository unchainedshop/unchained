import React from 'react';

import { useIntl } from 'react-intl';
import Link from 'next/link';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import generateUniqueId from '../../../common/utils/getUniqueId';
import { useFormatPrice } from '../../../common/utils/utils';

const AssignmentListCompact = ({ assignments }) => {
  const { formatMessage } = useIntl();
  const { formatPrice } = useFormatPrice();
  if (!assignments?.length) return null;

  return (
    <div className="space-y-4">
      {assignments.map(({ assignment }, idx) => {
        const assignedProduct = assignment?.product;
        const price = formatPrice(assignedProduct?.commerce?.pricing?.[0]);
        const image = assignedProduct?.media?.[0]?.file?.url;
        return (
          <div
            key={idx}
            className="flex gap-4 items-center border rounded-xl p-3 shadow-sm bg-surface-input"
          >
            <ImageWithFallback
              src={image}
              alt={formatMessage({
                id: 'product-image',
                defaultMessage: 'Product image',
              })}
              width={60}
              height={60}
              className="rounded-md object-cover"
            />

            <div className="flex-1 space-y-1">
              <div className="text-sm font-semibold text-text-primary">
                {assignedProduct?.texts?.title}{' '}
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                {Object.entries(assignment.vector).map(([key, value]: any) => (
                  <span
                    key={key}
                    className="bg-surface-raised text-slate-800 dark:text-white px-2 py-0.5 rounded"
                  >
                    {key}: {value}
                  </span>
                ))}
              </div>

              <div className="text-xs text-text-muted">
                {assignedProduct?.type?.replace('_PRODUCT', '')} ·{' '}
                {assignedProduct?.warehousing?.sku &&
                  formatMessage({ id: 'sku', defaultMessage: 'SKU' })}
                {': '}
                {assignedProduct?.warehousing?.sku}{' '}
              </div>
              <span className="text-xs text-text-muted">
                {formatMessage({ id: 'id', defaultMessage: 'ID' })}:{' '}
                {assignedProduct?._id}
              </span>
            </div>

            {price && (
              <div className="text-right text-sm font-semibold text-text-primary min-w-[80px]">
                {price}
              </div>
            )}
            {assignedProduct && (
              <div className="ml-4">
                <Link
                  href={`/products?slug=${generateUniqueId(assignedProduct)}`}
                  className="text-sm px-3 py-1 rounded-md border border-border-default hover:bg-surface-raised text-slate-700 dark:text-white"
                >
                  {formatMessage({ id: 'edit', defaultMessage: 'Edit' })}
                </Link>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default AssignmentListCompact;
