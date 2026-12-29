import type { ElementType } from 'react';
import {
  AdjustmentsHorizontalIcon,
  BoltIcon,
  CalendarIcon,
  CubeIcon,
  DocumentTextIcon,
  InboxStackIcon,
  RectangleStackIcon,
  UserIcon,
} from '@heroicons/react/24/outline';
import {
  IRoleAction,
  ISearchableEntity,
  type IGlobalSearchQuery,
} from '../../../gql/types';
import generateUniqueId from '../../common/utils/getUniqueId';

export type SearchResult =
  IGlobalSearchQuery['globalSearch']['results'][number];

interface SearchEntity {
  /** Message id and english text of a single entity. */
  labelId: string;
  defaultLabel: string;
  icon: ElementType;
  /** List view of the entity. */
  path: string;
  requiredRole: IRoleAction;
}

/** Everything the search needs to know about the entities it can find. */
export const searchEntities: Record<ISearchableEntity, SearchEntity> = {
  PRODUCT: {
    labelId: 'product',
    defaultLabel: 'Product',
    icon: CubeIcon,
    path: '/products',
    requiredRole: IRoleAction.ViewProducts,
  },
  USER: {
    labelId: 'user',
    defaultLabel: 'User',
    icon: UserIcon,
    path: '/users',
    requiredRole: IRoleAction.ViewUsers,
  },
  ORDER: {
    labelId: 'order',
    defaultLabel: 'Order',
    icon: InboxStackIcon,
    path: '/orders',
    requiredRole: IRoleAction.ViewOrders,
  },
  ASSORTMENT: {
    labelId: 'assortment',
    defaultLabel: 'Assortment',
    icon: RectangleStackIcon,
    path: '/assortments',
    requiredRole: IRoleAction.ViewAssortments,
  },
  FILTER: {
    labelId: 'filter',
    defaultLabel: 'Filter',
    icon: AdjustmentsHorizontalIcon,
    path: '/filters',
    requiredRole: IRoleAction.ViewFilters,
  },
  ENROLLMENT: {
    labelId: 'enrollment',
    defaultLabel: 'Enrollment',
    icon: CalendarIcon,
    path: '/enrollments',
    requiredRole: IRoleAction.ViewEnrollments,
  },
  QUOTATION: {
    labelId: 'quotation',
    defaultLabel: 'Quotation',
    icon: DocumentTextIcon,
    path: '/quotations',
    requiredRole: IRoleAction.ViewQuotations,
  },
  WORK: {
    labelId: 'work',
    defaultLabel: 'Work',
    icon: BoltIcon,
    path: '/works',
    requiredRole: IRoleAction.ViewWorkQueue,
  },
};

interface SearchResultView {
  entity: SearchEntity;
  title: string;
  href: string;
  imageUrl?: string;
}

/** Title, image and detail page of a search result. */
export const getSearchResultView = (result: SearchResult): SearchResultView => {
  switch (result.__typename) {
    case 'User':
      return {
        entity: searchEntities.USER,
        title:
          result.name ||
          result.username ||
          result.emails?.[0]?.address ||
          result._id,
        href: `/users?userId=${result._id}`,
        imageUrl: result.avatar?.url,
      };
    case 'Order':
      return {
        entity: searchEntities.ORDER,
        title: result.orderNumber || result._id,
        href: `/orders?orderId=${result._id}`,
      };
    case 'Assortment':
      return {
        entity: searchEntities.ASSORTMENT,
        title: result.texts?.title || result._id,
        href: `/assortments?assortmentSlug=${generateUniqueId(result)}`,
        imageUrl: result.media?.[0]?.file?.url,
      };
    case 'Filter':
      return {
        entity: searchEntities.FILTER,
        title: result.key || result._id,
        href: `/filters?filterId=${result._id}`,
      };
    case 'Enrollment':
      return {
        entity: searchEntities.ENROLLMENT,
        title: result._id,
        href: `/enrollments?enrollmentId=${result._id}`,
      };
    case 'Quotation':
      return {
        entity: searchEntities.QUOTATION,
        title: result._id,
        href: `/quotations?quotationId=${result._id}`,
      };
    case 'Work':
      return {
        entity: searchEntities.WORK,
        title: `${result.type} - ${result._id.slice(0, 8)}`,
        href: `/works?workerId=${result._id}`,
      };
    default:
      return {
        entity: searchEntities.PRODUCT,
        title: result.texts?.title || result._id,
        href: `/products?slug=${generateUniqueId(result)}`,
        imageUrl: result.media?.[0]?.file?.url,
      };
  }
};
