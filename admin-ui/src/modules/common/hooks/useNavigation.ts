import { useIntl } from 'react-intl';
import * as HeroIcons from '@heroicons/react/24/outline';
import {
  AdjustmentsHorizontalIcon,
  BoltIcon,
  CalendarIcon,
  Cog8ToothIcon,
  CommandLineIcon,
  CubeIcon,
  FolderArrowDownIcon,
  HomeModernIcon,
  InboxStackIcon,
  LinkIcon,
  QrCodeIcon,
  RectangleStackIcon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import { IRoleAction } from '../../../gql/types';
import useAuth from '../../Auth/useAuth';
import { usePlugins } from '../../plugins/PluginContext';
import {
  buildPluginNavigation,
  compareSortOrder,
} from '../../plugins/pluginNavigation';
import useRecentExports from '../../work/hooks/useRecentExports';
import QuotationIcon from '../components/QuotationIcon';
import useFormatDateTime from '../utils/useFormatDateTime';
import useApp from './useApp';
import useShopConfiguration from './useShopConfiguration';
import useShopInfo from './useShopInfo';

// plugins name any icon of the outline set in their manifest, e.g. `chart-bar`
const resolveIcon = (iconName?: string) => {
  if (!iconName) return null;
  const pascalCase =
    iconName
      .split('-')
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join('') + 'Icon';
  return HeroIcons[pascalCase] || null;
};

/** All entries of the main navigation, `SideNav` hides those without permission. */
const useNavigation = () => {
  const { formatMessage } = useIntl();
  const { isSystemReady } = useApp();
  const { shopInfo } = useShopInfo();
  const { isAdmin, hasRole } = useAuth();
  const { manifests } = usePlugins();
  const { formatDateTime } = useFormatDateTime();
  const { configuration, loading: configurationLoading } =
    useShopConfiguration();
  const recentExports = useRecentExports({
    skip: !hasRole(IRoleAction.ViewWorkQueue),
    formatDateTime,
  });

  const showSetupLabel =
    !configurationLoading && !configuration.isFullyConfigured && isAdmin();

  return [
    {
      _sortOrder: 0,
      name: showSetupLabel
        ? formatMessage({
            id: 'complete_system_setup',
            defaultMessage: 'Complete Setup',
          })
        : formatMessage({ id: 'dashboard', defaultMessage: 'Dashboard' }),
      icon: HomeModernIcon,
      href: '/',
    },
    isSystemReady && {
      _sortOrder: 10,
      name: formatMessage({ id: 'copilot', defaultMessage: 'Copilot' }),
      requiredRole: (user) => user?.roles?.includes('admin'),
      icon: CommandLineIcon,
      href: '/copilot',
    },
    {
      _sortOrder: 20,
      name: formatMessage({
        id: 'recent_exports',
        defaultMessage: 'Recent exports',
      }),
      requiredRole: 'viewWorkQueue',
      icon: FolderArrowDownIcon,
      href: '/exports',
      count: recentExports?.count || '',
    },
    isSystemReady && {
      _sortOrder: 30,
      name: formatMessage({
        id: 'orders',
        defaultMessage: 'Orders',
      }),
      requiredRole: 'viewOrders',
      icon: InboxStackIcon,
      href: '/orders',
    },
    isSystemReady && {
      _sortOrder: 40,
      name: formatMessage({
        id: 'products',
        defaultMessage: 'Products',
      }),
      requiredRole: 'viewProducts',
      icon: CubeIcon,
      href: '/products',
    },
    isSystemReady && {
      _sortOrder: 50,
      name: formatMessage({ id: 'assortments', defaultMessage: 'Assortments' }),
      icon: RectangleStackIcon,
      href: '/assortments',
      requiredRole: 'viewAssortments',
    },
    isSystemReady && {
      _sortOrder: 60,
      name: formatMessage({ id: 'filters', defaultMessage: 'Filters' }),
      icon: AdjustmentsHorizontalIcon,
      requiredRole: 'viewFilters',
      href: '/filters',
    },
    isSystemReady && {
      _sortOrder: 70,
      name: formatMessage({ id: 'users', defaultMessage: 'Users' }),
      icon: UsersIcon,
      href: '/users',
      requiredRole: 'viewUsers',
    },
    isSystemReady && {
      _sortOrder: 80,
      name: formatMessage({
        id: 'enrollments',
        defaultMessage: 'Enrollments',
      }),
      href: '/enrollments',
      requiredRole: 'viewEnrollments',
      icon: CalendarIcon,
    },
    isSystemReady && {
      _sortOrder: 90,
      name: formatMessage({
        id: 'quotations',
        defaultMessage: 'Quotations',
      }),
      href: '/quotations',
      icon: QuotationIcon,
      requiredRole: 'viewQuotations',
    },
    isSystemReady && {
      _sortOrder: 100,
      name: formatMessage({ id: 'tokens', defaultMessage: 'Tokens' }),
      icon: QrCodeIcon,
      href: '/tokens',
      requiredRole: 'viewTokens',
    },
    {
      _sortOrder: 110,
      name: formatMessage({ id: 'system', defaultMessage: 'System settings' }),
      icon: Cog8ToothIcon,
      children: [
        {
          name: formatMessage({
            id: 'currencies',
            defaultMessage: 'Currencies',
          }),
          requiredRole: 'viewCurrencies',
          href: '/currency',
        },
        {
          name: formatMessage({ id: 'countries', defaultMessage: 'Countries' }),
          href: '/country',
          requiredRole: 'viewCountries',
        },
        {
          name: formatMessage({ id: 'languages', defaultMessage: 'Languages' }),
          href: '/language',
          requiredRole: 'viewLanguages',
        },
        isSystemReady && {
          name: formatMessage({
            id: 'delivery_providers',
            defaultMessage: 'Delivery providers',
          }),
          requiredRole: 'viewDeliveryProviders',
          href: '/delivery-provider',
        },
        isSystemReady && {
          name: formatMessage({
            id: 'payment_providers',
            defaultMessage: 'Payment providers',
          }),
          requiredRole: 'viewPaymentProviders',
          href: '/payment-provider',
        },
        isSystemReady && {
          name: formatMessage({
            id: 'warehousing_provider',
            defaultMessage: 'Warehousing provider',
          }),
          requiredRole: 'viewWarehousingProviders',
          href: '/warehousing-provider',
        },
      ].filter(Boolean),
    },
    {
      _sortOrder: 120,
      name: formatMessage({ id: 'activities', defaultMessage: 'Activities' }),
      icon: BoltIcon,
      children: [
        {
          name: formatMessage({
            id: 'work_queue',
            defaultMessage: 'Work queue',
          }),
          requiredRole: 'viewWorkQueue',
          href: '/works',
        },
        {
          name: formatMessage({ id: 'event', defaultMessage: 'Events' }),
          href: '/events',
          requiredRole: 'viewEvents',
        },
      ],
    },
    shopInfo?.adminUiConfig?.externalLinks?.length && {
      _sortOrder: 130,
      name: formatMessage({ id: 'extensions', defaultMessage: 'Extensions' }),
      icon: LinkIcon,
      href: '/',
      children: shopInfo?.adminUiConfig?.externalLinks?.map((link) => {
        let normalizedHref = link.href;
        if (link?.target === 'SELF')
          normalizedHref = `/external?url=${encodeURIComponent(link.href)}`;

        return {
          name: link.title,
          href: normalizedHref,
        };
      }),
    },
    ...buildPluginNavigation(manifests, resolveIcon),
  ]
    .filter(Boolean)
    .sort(compareSortOrder);
};

export default useNavigation;
