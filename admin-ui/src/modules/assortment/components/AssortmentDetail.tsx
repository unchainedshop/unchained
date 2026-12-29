import { useIntl } from 'react-intl';
import { IRoleAction } from '../../../gql/types';
import { usePlugins } from '../../plugins/PluginContext';
import PluginSlot from '../../plugins/PluginSlot';

import {
  DocumentTextIcon,
  LinkIcon,
  FilmIcon,
  CubeIcon,
  FunnelIcon,
  PuzzlePieceIcon,
} from '@heroicons/react/20/solid';

import LocaleWrapper from '../../common/components/LocaleWrapper';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import AssortmentTextForm from './AssortmentTextForm';
import AssortmentMediaForm from './AssortmentMediaForm';
import AssortmentLinks from './AssortmentLinks';
import AssortmentProducts from './AssortmentProducts';
import AssortmentFilters from './AssortmentFilters';
import useUpdateAssortment from '../hooks/useUpdateAssortment';
import Tab from '@/components/ui/Tab';
import TagList from '@/components/ui/Tag/TagList';
import useAuth from '../../Auth/useAuth';
import DisplayExtendedFields from '../../common/components/DisplayExtendedFields';
import useApp from '../../common/hooks/useApp';

const GetCurrentTab = ({ id, selectedView, ...extendedData }) => {
  if (selectedView === 'texts')
    return (
      <LocaleWrapper>
        <AssortmentTextForm assortmentId={id} />
      </LocaleWrapper>
    );
  if (selectedView === 'links')
    return (
      <LocaleWrapper>
        <AssortmentLinks assortmentId={id} />
      </LocaleWrapper>
    );
  if (selectedView === 'media')
    return (
      <ErrorBoundary>
        <LocaleWrapper>
          <AssortmentMediaForm assortmentId={id} />
        </LocaleWrapper>
      </ErrorBoundary>
    );
  if (selectedView === 'products')
    return (
      <LocaleWrapper>
        <AssortmentProducts assortmentId={id} />
      </LocaleWrapper>
    );
  if (selectedView === 'filters')
    return (
      <LocaleWrapper>
        <AssortmentFilters assortmentId={id} />
      </LocaleWrapper>
    );
  if (selectedView === 'extended')
    return (
      <LocaleWrapper>
        <DisplayExtendedFields data={extendedData} />
      </LocaleWrapper>
    );
  if (selectedView?.startsWith('plugin:')) {
    const componentName = selectedView.replace('plugin:', '');
    return (
      <PluginSlot slot="assortment:tabs" entityId={id}>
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
      <AssortmentTextForm assortmentId={id} />
    </LocaleWrapper>
  );
};
const AssortmentDetail = ({ assortment, extendedData }) => {
  const { hasRole } = useAuth();
  const { shopInfo } = useApp();
  const { getSlotPlugins } = usePlugins();
  const { formatMessage } = useIntl();
  const { updateAssortment } = useUpdateAssortment();

  const assortmentOptions = [
    {
      id: 'texts',
      title: formatMessage({
        id: 'texts',
        defaultMessage: 'Texts',
      }),
      Icon: <DocumentTextIcon className="h-5 w-5" />,
    },

    {
      id: 'links',
      title: formatMessage({
        id: 'links',
        defaultMessage: 'Links',
      }),
      Icon: <LinkIcon className="h-5 w-5" />,
    },
    {
      id: 'media',
      title: formatMessage({
        id: 'media',
        defaultMessage: 'Media',
      }),
      Icon: <FilmIcon className="h-5 w-5" />,
    },
    {
      id: 'products',
      title: formatMessage({
        id: 'products',
        defaultMessage: 'Products',
      }),
      Icon: <CubeIcon className="h-5 w-5" />,
    },
    {
      id: 'filters',
      title: formatMessage({
        id: 'filters',
        defaultMessage: 'Filters',
      }),
      Icon: <FunnelIcon className="h-5 w-5" />,
    },
    extendedData !== null && {
      id: 'extended',
      title: formatMessage({
        id: 'extended-fields',
        defaultMessage: 'Extended',
      }),
      Icon: <PuzzlePieceIcon className="h-5 w-5" />,
    },
    ...getSlotPlugins('assortment:tabs').map(({ config }) => ({
      id: `plugin:${config.component}`,
      title: config.label,
      Icon: <PuzzlePieceIcon className="h-5 w-5" />,
    })),
  ];

  const updateAssortmentTags = async ({ tags }) => {
    await updateAssortment({
      assortmentId: assortment?._id,
      assortment: { tags },
    });
    return true;
  };

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-10">
        <TagList
          defaultValue={assortment?.tags}
          onSubmit={updateAssortmentTags}
          enableEdit={hasRole(IRoleAction.ManageAssortments)}
          availableTagOptions={
            shopInfo?.adminUiConfig?.assortmentTags
              ?.filter((t) => !(assortment?.tags || [])?.includes(t))
              ?.map((tag) => ({
                value: tag,
                label: tag,
              })) || []
          }
        />
      </div>

      <Tab tabItems={assortmentOptions} defaultTab="texts">
        <GetCurrentTab id={assortment?._id} {...extendedData} />
      </Tab>
    </>
  );
};

export default AssortmentDetail;
