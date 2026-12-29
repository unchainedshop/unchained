import { useIntl } from 'react-intl';
import {
  DocumentTextIcon,
  ClipboardDocumentListIcon,
  PuzzlePieceIcon,
} from '@heroicons/react/20/solid';
import SelectOptions from '../../common/components/SelectOptions';
import Tab from '@/components/ui/Tab';
import FilterTextForm from './FilterTextForm';
import FilterOptions from './FilterOptions';
import FilterSummary from './FilterSummary';
import useFilterStatusOptions from '../hooks/useFilterStatusOptions';
import DisplayExtendedFields from '../../common/components/DisplayExtendedFields';
import LocaleWrapper from '../../common/components/LocaleWrapper';
import { usePlugins } from '../../plugins/PluginContext';
import PluginSlot from '../../plugins/PluginSlot';

const GetCurrentTab = ({ selectedView, id, ...extendedData }) => {
  if (selectedView === 'text')
    return (
      <LocaleWrapper>
        <FilterTextForm filterId={id} />
      </LocaleWrapper>
    );

  if (selectedView === 'options')
    return (
      <LocaleWrapper>
        <FilterOptions filterId={id} />
      </LocaleWrapper>
    );
  if (selectedView === 'extended')
    return <DisplayExtendedFields data={extendedData} />;
  if (selectedView?.startsWith('plugin:')) {
    const componentName = selectedView.replace('plugin:', '');
    return (
      <PluginSlot slot="filter:tabs" entityId={id}>
        {(Component, config) =>
          config.component === componentName ? (
            <Component entityId={id} />
          ) : null
        }
      </PluginSlot>
    );
  }
  return (
    <LocaleWrapper>
      <FilterTextForm filterId={id} />
    </LocaleWrapper>
  );
};

const FilterDetail = ({ filter, extendedData }) => {
  const { _id: filterId, isActive, key, type } = filter || {};
  const { formatMessage } = useIntl();
  const statusOptions = useFilterStatusOptions({ filterId, isActive });
  const { getSlotPlugins } = usePlugins();

  const filterOptions = [
    {
      id: 'text',
      title: formatMessage({
        id: 'text',
        defaultMessage: 'Text',
      }),
      Icon: <DocumentTextIcon className="h-5 w-5" />,
    },

    {
      id: 'options',
      title: formatMessage({
        id: 'options',
        defaultMessage: 'Options',
      }),
      Icon: <ClipboardDocumentListIcon className="h-5 w-5" />,
    },
    extendedData !== null && {
      id: 'extended',
      title: formatMessage({
        id: 'extended-fields',
        defaultMessage: 'Extended',
      }),
      Icon: <PuzzlePieceIcon className="h-5 w-5" />,
    },
    ...getSlotPlugins('filter:tabs').map(({ config }) => ({
      id: `plugin:${config.component}`,
      title: config.label,
      Icon: <PuzzlePieceIcon className="h-5 w-5" />,
    })),
  ].filter(Boolean);

  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <FilterSummary filterKey={key} filterType={type} />
        </div>
        <div className="self-end">
          <SelectOptions
            options={statusOptions}
            type={formatMessage({ id: 'filter', defaultMessage: 'Filter' })}
          />
        </div>
      </div>

      <Tab tabItems={filterOptions} defaultTab="text">
        <GetCurrentTab id={filter?._id} {...extendedData} />
      </Tab>
    </>
  );
};

export default FilterDetail;
