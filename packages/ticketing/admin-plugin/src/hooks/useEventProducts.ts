import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useAuth } from '@unchainedshop/admin-ui/hooks';

// DateTime arguments are served as the DateTimeISO scalar, so the variables are declared as such.
const TicketEventsQuery = gql`
  query TicketEvents(
    $queryString: String
    $limit: Int
    $offset: Int
    $includeDrafts: Boolean = true
    $sort: [SortOptionInput!]
    $slotFrom: DateTimeISO
    $slotTo: DateTimeISO
    $forceLocale: Locale
    $standalone: Boolean
    $tags: [LowerCaseString!]
    $withSoldTickets: Boolean! = false
  ) {
    ticketEvents(
      queryString: $queryString
      limit: $limit
      offset: $offset
      includeDrafts: $includeDrafts
      sort: $sort
      slotFrom: $slotFrom
      slotTo: $slotTo
      standalone: $standalone
      tags: $tags
    ) {
      _id
      status
      tags
      ... on TokenizedProduct {
        texts(forceLocale: $forceLocale) {
          _id
          slug
          title
          subtitle
        }
        media(limit: 1) {
          _id
          file {
            _id
            url
            name
          }
        }
        contractConfiguration {
          supply
        }
        event {
          isCanceled
          soldTickets @include(if: $withSoldTickets)
          startsAt
          location
          category
          categoryTitle
        }
      }
    }
    ticketEventsCount(
      includeDrafts: $includeDrafts
      queryString: $queryString
      slotFrom: $slotFrom
      slotTo: $slotTo
      standalone: $standalone
      tags: $tags
    )
  }
`;

/** One page of ticket events; slotFrom/slotTo filter and sort order by event start, standalone leaves the performances of productions out. */
const useEventProducts = ({
  queryString = null,
  limit = 50,
  offset = 0,
  slotFrom,
  slotTo,
  sort,
  standalone = null,
  tags,
}: {
  queryString?: string;
  limit?: number;
  offset?: number;
  slotFrom?: string;
  slotTo?: string;
  sort?: { key: string; value: string }[];
  standalone?: boolean | null;
  tags?: string[];
}) => {
  const { hasRole } = useAuth();
  const withSoldTickets = ['viewTokens', 'manageProducts', 'scanTicket'].some((action) =>
    hasRole(action),
  );
  const { data, loading, error } = useQuery<any>(TicketEventsQuery, {
    variables: { queryString, limit, offset, slotFrom, slotTo, sort, standalone, tags, withSoldTickets },
  });

  return {
    products: data?.ticketEvents || [],
    productsCount: data?.ticketEventsCount || 0,
    loading,
    error,
  };
};

export default useEventProducts;
