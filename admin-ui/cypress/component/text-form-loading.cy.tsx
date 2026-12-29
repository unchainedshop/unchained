import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import React from 'react';
import { IRoleAction } from '../../src/gql/types';
import AuthContext from '../../src/modules/Auth/AuthContext';
import AppContext from '../../src/modules/common/components/AppContext';
import FilterTextForm from '../../src/modules/filter/components/FilterTextForm';

const mountForm = ({ canManage = true } = {}) => {
  let respond: () => void;
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(
      () =>
        new Observable((observer) => {
          respond = () => {
            observer.next({
              data: {
                translatedFilterTexts: [
                  {
                    __typename: 'FilterTexts',
                    _id: 'text-id',
                    locale: 'en',
                    title: 'Color',
                    subtitle: 'All colors',
                  },
                ],
              },
            });
            observer.complete();
          };
        }),
    ),
  });

  cy.mount(
    <ApolloProvider client={client}>
      <AuthContext.Provider
        value={{
          isAdmin: () => false,
          hasRole: (action) =>
            canManage && action === IRoleAction.ManageFilters,
        }}
      >
        <AppContext.Provider
          value={{ selectedLocale: 'en', languageDialectList: [] } as any}
        >
          <FilterTextForm filterId="filter-id" />
        </AppContext.Provider>
      </AuthContext.Provider>
    </ApolloProvider>,
  );

  return { respond: () => respond() };
};

describe('text form', () => {
  it('accepts input only after the stored texts have arrived', () => {
    const api = mountForm();

    cy.get('input[name="title"]').should('be.disabled');
    cy.then(() => api.respond());
    cy.get('input[name="title"]')
      .should('be.enabled')
      .and('have.value', 'Color')
      .clear()
      .type('Colour');
    cy.get('input[name="title"]').should('have.value', 'Colour');
  });

  it('stays read-only without the permission to manage the entity', () => {
    const api = mountForm({ canManage: false });

    cy.get('input[name="title"]').should('be.disabled');
    cy.then(() => api.respond());
    cy.get('input[name="title"]')
      .should('have.value', 'Color')
      .and('be.disabled');
    cy.get('input[type="submit"]').should('not.exist');
  });
});
