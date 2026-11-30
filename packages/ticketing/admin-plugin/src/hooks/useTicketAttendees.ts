import { gql } from '@apollo/client';
import { useEffect, useRef } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { useAuth } from '@unchainedshop/admin-ui/hooks';

const TicketAttendeesQuery = gql`
  query TicketAttendees(
    $productIds: [ID!]!
    $queryString: String
    $limit: Int!
    $offset: Int!
    $withContacts: Boolean!
    $withAvatar: Boolean!
  ) {
    ticketAttendees(productIds: $productIds, queryString: $queryString, limit: $limit, offset: $offset) {
      hasMore
      tickets {
        _id
        product {
          _id
        }
        tokenSerialNumber
        quantity
        ticketStatus
        invalidatedDate
        cancelledDate
        attendeeName
        user {
          _id
          name
          primaryEmail @include(if: $withContacts) {
            address
          }
          lastContact @include(if: $withContacts) {
            emailAddress
            telNumber
          }
          avatar @include(if: $withAvatar) {
            _id
            url
          }
        }
      }
    }
  }
`;

const useTicketAttendees = (
  productIds: string[],
  queryString: string,
  offset: number,
  withAvatar: boolean,
  revision?: string,
) => {
  const client = useApolloClient();
  const withContacts = useAuth().hasRole('viewUserContactInfos');
  const limit = 100;
  const variables = { productIds, queryString, offset, limit, withContacts, withAvatar };
  const { data, loading, error, refetch } = useQuery<any>(TicketAttendeesQuery, {
    variables,
    skip: !productIds.length,
    fetchPolicy: 'network-only',
    errorPolicy: 'all',
  });
  const previous = useRef(revision);
  useEffect(() => {
    if (previous.current === revision) return;
    previous.current = revision;
    void refetch();
  }, [revision, refetch]);
  const fetchAll = async () => {
    const tickets: any[] = [];
    for (;;) {
      const page = await client.query<any>({
        query: TicketAttendeesQuery,
        variables: {
          ...variables,
          offset: tickets.length,
          limit: 200,
          queryString: null,
          withAvatar: false,
        },
        fetchPolicy: 'no-cache',
        errorPolicy: 'all',
      });
      if (!page.data?.ticketAttendees) throw page.error ?? new Error('Could not load attendees');
      tickets.push(...page.data.ticketAttendees.tickets);
      if (!page.data.ticketAttendees.hasMore) return tickets;
    }
  };
  return { ...data?.ticketAttendees, limit, loading, error, fetchAll };
};

export default useTicketAttendees;
