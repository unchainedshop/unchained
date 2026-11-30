import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { parseUniqueId } from '../utils/misc.ts';

export const TicketEventDetailQuery = gql`
  query TicketEventDetail($productId: ID!) {
    product(productId: $productId) {
      _id
      status
      tags
      ... on TokenizedProduct {
        texts {
          _id
          slug
          title
          subtitle
          description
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
          startsAt
          endsAt
          doorsOpenAt
          location
          category
          categoryTitle
          durationMinutes
          doorsOpenMinutesBefore
          overridden
          salesStartsAt
          salesEndsAt
          ownSaleRules {
            onSale
            salesStart {
              at
              minutesBeforeStart
            }
            salesEnd {
              at
              minutesBeforeStart
            }
            maxPerOrder
          }
          admissions {
            tickets
            active
            redeemed
            cancelled
          }
        }
        proxies {
          ... on ConfigurableProduct {
            _id
            tags
            texts {
              _id
              slug
              title
            }
            ticketProduction {
              saleRules {
                onSale
                salesStart {
                  at
                  minutesBeforeStart
                }
                salesEnd {
                  at
                  minutesBeforeStart
                }
                maxPerOrder
              }
            }
          }
        }
      }
    }
  }
`;

const useEventProduct = ({ slug }: { slug: string }) => {
  const productId = parseUniqueId(slug);

  const { data, loading, error } = useQuery<any>(TicketEventDetailQuery, {
    skip: !productId,
    variables: { productId },
  });

  return {
    product: data?.product,
    loading,
    error,
  };
};

export default useEventProduct;
