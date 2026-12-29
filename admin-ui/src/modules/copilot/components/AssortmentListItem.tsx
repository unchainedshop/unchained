import React from 'react';
import Link from 'next/link';
import { useIntl } from 'react-intl';
import clsx from 'clsx';
import { FolderIcon, CalendarIcon } from '@heroicons/react/24/outline';
import Badge from '@/components/ui/Badge';
import generateUniqueId from '../../common/utils/getUniqueId';
import useFormatDateTime from '@/modules/common/utils/useFormatDateTime';

interface AssortmentListItemProps {
  assortment: any;
  className?: string;
}

const AssortmentListItem: React.FC<AssortmentListItemProps> = ({
  assortment,
  className,
}) => {
  const { formatMessage } = useIntl();
  const { formatDateTime } = useFormatDateTime();

  const getStatusBadge = (isActive: boolean) => {
    return (
      <Badge
        text={
          isActive
            ? formatMessage({
                id: 'active',
                defaultMessage: 'Active',
              })
            : formatMessage({
                id: 'inactive',
                defaultMessage: 'Inactive',
              })
        }
        color={isActive ? 'green' : 'yellow'}
        square
        dotted
      />
    );
  };

  const getAssortmentImage = () => {
    const media = assortment.media?.[0];
    if (media?.file?.url) {
      return (
        <img
          src={media.file.url}
          alt={
            assortment.texts?.title ||
            formatMessage({
              id: 'untitled_assortment',
              defaultMessage: 'Untitled Assortment',
            })
          }
          className="w-full h-32 object-cover"
        />
      );
    }
    return (
      <div className="w-full h-32 bg-surface-raised flex items-center justify-center">
        <FolderIcon className="w-12 h-12 text-slate-400 dark:text-slate-600" />
      </div>
    );
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return '';
    return formatDateTime(dateString, { dateStyle: 'medium' });
  };

  return (
    <div
      className={clsx(
        'bg-surface rounded-lg border border-border-subtle overflow-hidden hover:shadow-md transition-shadow',
        className,
      )}
      style={{
        display: 'grid',
        gridTemplateRows: 'subgrid',
        gridRow: 'span 6',
      }}
    >
      {/* 1. Image */}
      <div className="relative">
        {getAssortmentImage()}
        <div className="absolute top-3 right-3">
          {getStatusBadge(assortment.isActive)}
        </div>
      </div>

      {/* 2. Title */}
      <h3 className="font-medium text-text-primary line-clamp-2 px-4 pt-0">
        {assortment.texts?.title ||
          formatMessage({
            id: 'untitled_assortment',
            defaultMessage: 'Untitled Assortment',
          })}
      </h3>

      {/* 3. Subtitle */}
      <div className="px-4">
        {assortment.texts?.subtitle ? (
          <p className="text-sm text-text-secondary line-clamp-2">
            {assortment.texts.subtitle}
          </p>
        ) : (
          <div className="h-5"></div>
        )}
      </div>

      {/* 4. Metadata */}
      <div className="flex items-center justify-between text-xs text-text-muted px-4">
        <div className="flex items-center gap-1">
          <CalendarIcon className="w-3 h-3" />
          {formatDate(assortment.updated)}
        </div>
        {assortment.sequence && (
          <span className="font-mono">#{assortment.sequence}</span>
        )}
      </div>

      {/* 5. Tags */}
      <div className="px-4">
        <span className="text-xs text-text-muted truncate">
          {formatMessage({ id: 'id', defaultMessage: 'ID' })}: {assortment._id}
        </span>
        {assortment.tags && assortment.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {assortment.tags.slice(0, 3).map((tag: string, index: number) => (
              <span
                key={index}
                className="px-2 py-1 text-xs bg-surface-raised text-text-secondary rounded"
              >
                {tag}
              </span>
            ))}
            {assortment.tags.length > 3 && (
              <span className="px-2 py-1 text-xs bg-surface-raised text-text-secondary rounded">
                +{assortment.tags.length - 3}
              </span>
            )}
          </div>
        ) : assortment.childrenCount > 0 ? (
          <div className="text-xs text-text-secondary">
            {formatMessage(
              {
                id: 'children_count',
                defaultMessage: '{count} children',
              },
              { count: assortment.childrenCount },
            )}
          </div>
        ) : (
          <div className="h-6"></div>
        )}
      </div>

      {/* 6. Actions */}
      <div className="border-t border-border-subtle flex items-center justify-center">
        <Link
          href={`/assortments?assortmentSlug=${generateUniqueId(assortment)}`}
          className="text-center text-sm text-text-primary hover:text-slate-800 dark:hover:text-slate-300 py-3"
        >
          {formatMessage({ id: 'edit', defaultMessage: 'Edit' })}
        </Link>
      </div>
    </div>
  );
};

export default AssortmentListItem;
