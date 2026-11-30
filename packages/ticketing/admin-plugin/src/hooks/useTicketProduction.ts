import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useAuth } from '@unchainedshop/admin-ui/hooks';
import { useMemo } from 'react';

// Sold tickets are counted, the tickets themselves are only loaded on a performance.
const TicketProductionDetailQuery = gql`
  query TicketProductionDetail(
    $productId: ID!
    $locale: Locale
    $withSoldTickets: Boolean! = false
    $withScopedSoldTickets: Boolean! = false
  ) {
    product(productId: $productId) {
      _id
      status
      tags
      texts(forceLocale: $locale) {
        _id
        slug
        title
        subtitle
        description
      }
      media {
        _id
        tags
        file {
          _id
          url
          name
        }
      }
      ... on ConfigurableProduct {
        ticketProduction {
          location
          durationMinutes
          doorsOpenMinutesBefore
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
          categories {
            code
            capacity
            pricing {
              amount
              currencyCode
              countryCode
              isTaxable
              isNetPrice
              minQuantity
            }
            option {
              _id
              value
              texts(forceLocale: $locale) {
                _id
                title
              }
            }
          }
        }
        assignments(includeInactive: true) {
          _id
          vectors {
            _id
            variation {
              _id
              key
            }
            option {
              _id
              value
            }
          }
          product {
            _id
            status
            ... on TokenizedProduct {
              texts {
                _id
                slug
              }
              contractConfiguration {
                supply
              }
              catalogPrice {
                amount
                currencyCode
              }
              event {
                soldTickets @include(if: $withSoldTickets)
                startsAt
                location
                durationMinutes
                doorsOpenMinutesBefore
                isCanceled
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
              }
            }
          }
        }
      }
    }
    ticketEvents(productionId: $productId, limit: 0) @include(if: $withScopedSoldTickets) {
      _id
      ... on TokenizedProduct {
        event {
          soldTickets
        }
      }
    }
  }
`;

const useTicketProduction = ({ productId, locale }: { productId: string; locale?: string }) => {
  const { hasRole } = useAuth();
  const withSoldTickets = hasRole('viewTokens');
  // Ticketing also grants managers and scanners access to the tickets of their visible events.
  const withScopedSoldTickets = !withSoldTickets && (hasRole('manageProducts') || hasRole('scanTicket'));
  const { data, loading, error, refetch } = useQuery<any>(TicketProductionDetailQuery, {
    skip: !productId,
    variables: { productId, locale, withSoldTickets, withScopedSoldTickets },
  });
  const production = useMemo(() => {
    const product = data?.product;
    if (!product?.assignments || !data.ticketEvents) return product;
    const salesById = new Map<string, number>(
      data.ticketEvents.map((eventProduct) => [eventProduct._id, eventProduct.event.soldTickets]),
    );
    return {
      ...product,
      assignments: product.assignments.map((assignment) => {
        const performance = assignment.product;
        const soldTickets = salesById.get(performance?._id);
        if (soldTickets === undefined) return assignment;
        return {
          ...assignment,
          product: { ...performance, event: { ...performance.event, soldTickets } },
        };
      }),
    };
  }, [data]);
  return { production, loading, error, refetch };
};

export default useTicketProduction;
