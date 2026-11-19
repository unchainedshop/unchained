import localizations from '../../src/i18n';
import generateUniqueId from '../../src/modules/common/utils/getUniqueId';
import {
  AddAssortmentFilterResponse,
  AssortmentFiltersResponse,
  AssortmentListResponse,
  AssortmentOperation,
  assortmentequestVariables,
  FiltersListResponse,
  RemoveAssortmentFilterResponse,
  Singleassortmentesponse,
  TranslatedAssortmentTextsResponse,
} from '../mock/assortment';
import { aliasMutation, fullAliasMutationName } from '../utils/aliasMutation';
import { aliasQuery, fullAliasName } from '../utils/aliasQuery';
import convertURLSearchParamToObj from '../utils/convertURLSearchParamToObj';
import hasOperationName from '../utils/hasOperationName';
import replaceIntlPlaceholder from '../utils/replaceIntlPlaceholder';

describe('Assortment Detail Filters', () => {
  const { assortment } = Singleassortmentesponse.data;
  beforeEach(() => {
    cy.intercept('POST', '/graphql', (req) => {
      if (hasOperationName(req, AssortmentOperation.GetAssortmentList)) {
        aliasQuery(req, AssortmentOperation.GetAssortmentList);
        req.reply(AssortmentListResponse);
      }
      if (hasOperationName(req, AssortmentOperation.GetSingleAssortment)) {
        aliasQuery(req, AssortmentOperation.GetSingleAssortment);
        req.reply(Singleassortmentesponse);
      }

      if (hasOperationName(req, AssortmentOperation.GetTranslatedTexts)) {
        aliasQuery(req, AssortmentOperation.GetTranslatedTexts);
        req.reply(TranslatedAssortmentTextsResponse);
      }
      if (hasOperationName(req, AssortmentOperation.FiltersList)) {
        aliasQuery(req, AssortmentOperation.FiltersList);
        req.reply(FiltersListResponse);
      }
      if (hasOperationName(req, AssortmentOperation.AssortmentFilters)) {
        aliasQuery(req, AssortmentOperation.AssortmentFilters);
        req.reply(AssortmentFiltersResponse);
      }
      if (hasOperationName(req, AssortmentOperation.AddFilter)) {
        aliasMutation(req, AssortmentOperation.AddFilter);
        req.reply(AddAssortmentFilterResponse);
      }
      if (hasOperationName(req, AssortmentOperation.RemoveFilter)) {
        aliasMutation(req, AssortmentOperation.RemoveFilter);
        req.reply(RemoveAssortmentFilterResponse);
      }
    });

    cy.viewport(1200, 800);
    cy.visit('/');
    cy.get('a[href="/assortments/"]')
      .contains(localizations.en.assortments)
      .click({ force: true });

    cy.wait(fullAliasName(AssortmentOperation.GetAssortmentList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include(
          assortmentequestVariables,
        );
        expect(response.body).to.deep.eq(AssortmentListResponse);
      },
    );

    cy.location('pathname').should('eq', '/assortments/');
    cy.get('h2').should('contain.text', localizations.en.assortments);

    cy.get(
      `a[href="/assortments/?assortmentSlug=${generateUniqueId(assortment)}"]`,
    )
      .contains(assortment?.texts?.title)
      .click();

    cy.wait(fullAliasName(AssortmentOperation.GetSingleAssortment)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          assortmentId: assortment._id,
        });
        expect(response.body).to.deep.eq(Singleassortmentesponse);
      },
    );

    cy.wait(fullAliasName(AssortmentOperation.GetTranslatedTexts)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          assortmentId: Singleassortmentesponse.data.assortment._id,
        });
        expect(response.body).to.deep.eq(TranslatedAssortmentTextsResponse);
      },
    );

    cy.url().should(
      'include',
      `/assortments/?assortmentSlug=${generateUniqueId(assortment)}`,
    );
    cy.get('h2').should(
      'contain.text',
      assortment?.texts?.title || 'Assortment',
    );

    cy.get('a#filters').contains(localizations.en.filters).click();

    cy.wait(fullAliasName(AssortmentOperation.FiltersList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          queryString: '',
          offset: 0,
          includeInactive: true,

          sort: [
            {
              key: 'created',
              value: 'DESC',
            },
          ],
        });
        expect(response.body).to.deep.eq(FiltersListResponse);
      },
    );

    cy.wait(fullAliasName(AssortmentOperation.AssortmentFilters)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          assortmentId: assortment._id,
        });
        expect(response.body).to.deep.eq(AssortmentFiltersResponse);
      },
    );
  });

  afterEach(() => {
    cy.location().should((loc) => {
      expect(loc.pathname).to.eq('/assortments/');
      expect(convertURLSearchParamToObj(loc.search)).to.deep.eq({
        assortmentSlug: generateUniqueId(assortment),
        tab: 'filters',
      });
    });
  });
  it('Should Navigate to [ASSORTMENT DETAIL FILTERS] tab successfully', () => {
    cy.get('form#assortment_filter_form').should('be.visible');
    cy.get('button[aria-describedby="assortment-filter"]').should(
      'have.length',
      2,
    );
  });

  it('Should [ADD TAG] successfully', () => {
    cy.get('#tags input[role="combobox"]')
      .clear({ force: true })
      .type('new{enter}', { force: true });
    cy.get('span#badge').should('contain.text', 'new');
  });

  it('Should [REMOVE TAG] successfully', () => {
    cy.get('#tags input[role="combobox"]')
      .clear({ force: true })
      .type('new{enter}', { force: true });
    cy.contains('span#badge', 'new').find('button').click();
    cy.contains('span#badge', 'new').should('not.exist');
  });

  it('Should [SEARCH] filter successfully', () => {
    cy.get('div:has(> input[name="filterId"]) input[role="combobox"]')
      .click({ force: true })
      .type('color');

    cy.wait(fullAliasName(AssortmentOperation.FiltersList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          queryString: 'color',
          offset: 0,
          includeInactive: true,

          sort: [
            {
              key: 'created',
              value: 'DESC',
            },
          ],
        });
        expect(response.body).to.deep.eq(FiltersListResponse);
      },
    );

    cy.get(
      '[class*="react-select__menu-list"] [class*="react-select__option"]',
    ).should('have.length.gte', 1);
  });

  it('Should [ADD FILTER] successfully', () => {
    cy.get('#tags input[role="combobox"]')
      .clear({ force: true })
      .type('new{enter}', { force: true });

    cy.get('span#badge').should('contain.text', 'new');

    cy.get('div:has(> input[name="filterId"]) input[role="combobox"]')
      .click({ force: true })
      .type('t');

    cy.wait(fullAliasName(AssortmentOperation.FiltersList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          queryString: 't',
          offset: 0,
          includeInactive: true,

          sort: [
            {
              key: 'created',
              value: 'DESC',
            },
          ],
        });
        expect(response.body).to.deep.eq(FiltersListResponse);
      },
    );
    cy.get('[class*="react-select__option"]').first().click();
    cy.get('input[type="submit"]').contains(localizations.en.save).click();

    cy.wait(fullAliasMutationName(AssortmentOperation.AddFilter)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          assortmentId: assortment._id,
          filterId: FiltersListResponse.data.filters[0]._id,
          tags: ['new'],
        });
        expect(response.body).to.deep.eq(AddAssortmentFilterResponse);
      },
    );

    cy.wait(fullAliasName(AssortmentOperation.AssortmentFilters)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          assortmentId: assortment._id,
        });
        expect(response.body).to.deep.eq(AssortmentFiltersResponse);
      },
    );
  });

  it('Should [ERROR] when required fields are not provided in add filter', () => {
    cy.get('input[type="submit"]').contains(localizations.en.save).click();

    cy.get('label[for="filterId"]').should(
      'contain.text',
      replaceIntlPlaceholder(
        localizations.en.error_required,
        localizations.en.filter,
      ),
    );

    cy.get('input[type="submit"]')
      .contains(localizations.en.save)
      .should('be.disabled');
  });

  it('should [DELETE] filter successfully', () => {
    const { filterAssignments } = AssortmentFiltersResponse.data.assortment;

    cy.get('button[aria-label="Actions menu"]').first().click({ force: true });
    cy.get('.fixed.w-48 button').contains(localizations.en.delete).click();
    cy.get('button[type="button"]#danger_continue')
      .contains(localizations.en.delete_filter)
      .click();

    cy.wait(fullAliasMutationName(AssortmentOperation.RemoveFilter)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          assortmentFilterId: filterAssignments[0]._id,
        });
        expect(response.body).to.deep.eq(RemoveAssortmentFilterResponse);
      },
    );

    cy.wait(fullAliasName(AssortmentOperation.AssortmentFilters)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          assortmentId: assortment._id,
        });
        expect(response.body).to.deep.eq(AssortmentFiltersResponse);
      },
    );
  });

  it('Should [CANCEL DELETE] filter successfully', () => {
    cy.get('button[aria-label="Actions menu"]').first().click({ force: true });
    cy.get('.fixed.w-48 button').contains(localizations.en.delete).click();
    cy.get('button[type="button"]#danger_cancel')
      .contains(localizations.en.cancel)
      .click();
  });
});
