import { CountryListResponse } from '../mock/country';
import { LanguagesResponse } from '../mock/language';
import { OrderListResponse } from '../mock/order';
import { ShopInfoResponse } from '../mock/shop-info';
import {
  CurrentUserResponse,
  SystemRolesResponse,
  UserWebAuthCredentials,
} from '../mock/user';

const defaultQueryResponses = {
  Countries: CountryListResponse,
  CurrentUser: CurrentUserResponse,
  Languages: LanguagesResponse,
  Orders: OrderListResponse,
  ShopInfo: ShopInfoResponse,
  SystemRoles: SystemRolesResponse,
  UserWebAuthnCredentials: UserWebAuthCredentials,
  UsersCount: { data: { usersCount: 1 } },
  WorkQueue: {
    data: { workQueue: [], workQueueCount: 0, activeWorkTypes: [] },
  },
  OrderAnalytics: {
    data: {
      orderStatistics: {
        __typename: 'OrderStatistics',
        confirmRecords: [],
        confirmCount: 0,
      },
    },
  },
  ShopStatus: {
    data: {
      countriesCount: CountryListResponse.data.countriesCount,
      currenciesCount: 1,
      languagesCount: LanguagesResponse.data.languagesCount,
      productsCount: 1,
      assortmentsCount: 1,
      filtersCount: 1,
      deliveryProvidersCount: 1,
      paymentProvidersCount: 1,
    },
  },
};

beforeEach(() => {
  cy.intercept('OPTIONS', '/chat', { statusCode: 200 });
  cy.intercept('POST', '/graphql', (req) => {
    const response = defaultQueryResponses[req.body.operationName];
    if (response) req.reply(response);
  });
  cy.viewport(1200, 800);
});
