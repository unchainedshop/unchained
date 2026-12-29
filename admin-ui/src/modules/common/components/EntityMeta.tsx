import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import useFormatDateTime from '../utils/useFormatDateTime';

interface EntityMetaProps {
  id: string;
  type?: string;
  created?: unknown;
  updated?: unknown;
  published?: unknown;
}

const MetaItem = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div>
    <dt className="text-xs text-text-muted">{label}</dt>
    <dd className="break-all font-mono text-sm">{children}</dd>
  </div>
);

/** Id, type and dates below the title of a detail page. */
const EntityMeta = ({
  id,
  type,
  created,
  updated,
  published,
}: EntityMetaProps) => {
  const { formatMessage } = useIntl();
  const { formatDateTime } = useFormatDateTime();

  const dates = [
    {
      label: formatMessage({ id: 'created', defaultMessage: 'Created' }),
      value: created,
    },
    {
      label: formatMessage({ id: 'updated', defaultMessage: 'Updated' }),
      value: updated,
    },
    {
      label: formatMessage({ id: 'published', defaultMessage: 'Published' }),
      value: published,
    },
  ].filter(({ value }) => value);

  return (
    <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-3 text-text-secondary">
      <MetaItem label={formatMessage({ id: 'id', defaultMessage: 'ID' })}>
        {id}
      </MetaItem>
      {type && (
        <MetaItem label={formatMessage({ id: 'type', defaultMessage: 'Type' })}>
          {type}
        </MetaItem>
      )}
      {dates.map(({ label, value }) => (
        <MetaItem key={label} label={label}>
          {formatDateTime(value, { dateStyle: 'medium', timeStyle: 'short' })}
        </MetaItem>
      ))}
    </dl>
  );
};

export default EntityMeta;
