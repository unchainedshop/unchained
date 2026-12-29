import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';

const ProvidersFilter = ({ providerType, onProviderFilterChange = null }) => {
  const { formatMessage } = useIntl();

  const router = useRouter();
  const setType = (e) => {
    const type = e.target.value;
    if (onProviderFilterChange) {
      onProviderFilterChange(e.target.value);
      return;
    }

    const { type: filterType, ...query } = router.query;
    if (type)
      router.push({
        query: {
          ...query,
          type,
        },
      });
    else
      router.push({
        query: {
          ...query,
        },
      });
  };
  return (
    <div className="w-full max-w-100">
      <div className="relative my-2 flex items-start">
        <select
          onChange={setType}
          {...(onProviderFilterChange
            ? { defaultValue: '' }
            : { value: (router.query.type as string) || '' })}
          id="select-type"
          aria-label={formatMessage({
            id: 'filter_by_type',
            defaultMessage: 'Filter by type',
          })}
          name="select-type"
          autoComplete="off"
          className="block w-full rounded-md border-border-default bg-surface-input text-text-primary shadow-xs focus:ring-focus-ring sm:text-sm"
        >
          <option value="">
            {formatMessage({
              id: 'filter_by_type',
              defaultMessage: 'Filter by type',
            })}
          </option>
          {providerType.map((type) => (
            <option key={type} value={type}>
              {formatMessage({
                id: type,
                defaultMessage: type,
                description: 'Delivery provider type',
              })}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};

export default ProvidersFilter;
