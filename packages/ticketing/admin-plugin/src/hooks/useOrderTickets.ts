import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';

const OrderTicketsQuery = gql`
  query OrderTickets($orderId: ID!) {
    order(orderId: $orderId) {
      _id
      items {
        _id
        tokens(includeTransferred: true) {
          _id
          tokenSerialNumber
          quantity
          ticketStatus
          invalidatedDate
          cancelledDate
          attendeeName
          product {
            _id
            event {
              startsAt
              categoryTitle
            }
            texts {
              _id
              title
            }
          }
        }
      }
    }
  }
`;

/** The tickets of an order: the tokens of its items that belong to a ticket event. */
const useOrderTickets = (orderId: string) => {
  const { data, loading } = useQuery<any>(OrderTicketsQuery, { variables: { orderId } });
  const tickets = (data?.order?.items || [])
    .flatMap(({ tokens }) => tokens || [])
    .filter(({ product }) => product?.event?.startsAt);
  return { tickets, loading };
};

export default useOrderTickets;
