import localizations from '../../src/i18n';
import {
  SingleQuotationResponse,
  UserQuotationsListResponse,
} from '../mock/user';
import { aliasMutation, fullAliasMutationName } from '../utils/aliasMutation';
import { aliasQuery, fullAliasName } from '../utils/aliasQuery';
import hasOperationName from '../utils/hasOperationName';

const QuotationOperations = {
  GetQuotations: 'Quotations',
  GetQuotation: 'Quotation',
  StatusTypes: 'StatusTypes',
};

const QuotationsListResponse = {
  data: {
    quotations: UserQuotationsListResponse.data.user.quotations,
    quotationsCount: UserQuotationsListResponse.data.user.quotations.length,
  },
};

const quotationStatusTypes = [
  'REQUESTED',
  'PROCESSING',
  'PROPOSED',
  'FULFILLED',
  'REJECTED',
].map((value) => ({ value, label: value }));

describe('Quotation', () => {
  beforeEach(() => {
    cy.intercept('POST', '/graphql', (req) => {
      if (hasOperationName(req, QuotationOperations.GetQuotations)) {
        aliasQuery(req, QuotationOperations.GetQuotations);
        req.reply(QuotationsListResponse);
      }
      if (hasOperationName(req, QuotationOperations.GetQuotation)) {
        aliasQuery(req, QuotationOperations.GetQuotation);
        req.reply(SingleQuotationResponse);
      }
    });

    cy.visit('/quotations');
    cy.wait(fullAliasName(QuotationOperations.GetQuotations));
  });

  it('Should navigate to [QUOTATIONS] page successfully', () => {
    cy.location('pathname').should('eq', '/quotations/');
    cy.get('tr').should('have.length.gte', 1);
  });

  it('Should display quotation list with correct data', () => {
    const [firstQuotation] = QuotationsListResponse.data.quotations;
    cy.contains(firstQuotation.quotationNumber).should('be.visible');
  });

  it('Should navigate to [QUOTATION DETAIL] page successfully', () => {
    const { quotation } = SingleQuotationResponse.data;

    cy.get(`a[href="/quotations/?quotationId=${quotation._id}"]`)
      .first()
      .click();

    cy.wait(fullAliasName(QuotationOperations.GetQuotation)).then(
      (currentSubject) => {
        expect(currentSubject.request.body.variables.quotationId).to.eq(
          quotation._id,
        );
      },
    );

    cy.url().should('include', `/quotations/?quotationId=${quotation._id}`);
    cy.contains(quotation.quotationNumber).should('be.visible');
  });

  it('Should display quotation product info in detail', () => {
    const { quotation } = SingleQuotationResponse.data;

    cy.get(`a[href="/quotations/?quotationId=${quotation._id}"]`)
      .first()
      .click();

    cy.wait(fullAliasName(QuotationOperations.GetQuotation));

    cy.contains(quotation.product.texts.title).should('be.visible');
  });

  const answers = [
    {
      name: 'VERIFY',
      status: 'REQUESTED',
      operation: 'VerifyQuotation',
      field: 'verifyQuotation',
      open: localizations.en['verify-quotation-submit'],
      title: localizations.en['verify-quotation-quotation'],
      fill: () => typeContext('{"note":"ok"}'),
      quotationContext: { note: 'ok' },
    },
    {
      name: 'REJECT',
      status: 'REQUESTED',
      operation: 'RejectQuotation',
      field: 'rejectQuotation',
      open: localizations.en['reject-quotation-submit'],
      title: localizations.en['reject-quotation-quotation'],
      fill: () => undefined,
      quotationContext: null,
    },
    {
      name: 'PROPOSE',
      status: 'PROCESSING',
      operation: 'MakeQuotationProposal',
      field: 'makeQuotationProposal',
      open: localizations.en.propose_quotation,
      title: localizations.en['make-proposal-header'],
      fill: () => {
        cy.get('input[name="price"]').type('12.50');
        cy.get('input[name="quantity"]').type('3');
        typeContext('{"note":"ok"}');
      },
      quotationContext: {
        note: 'ok',
        price: 1250,
        isNetPrice: false,
        isTaxable: true,
        quantity: 3,
      },
    },
  ];

  const typeContext = (context: string) =>
    cy
      .get('textarea[name="quotationContext"]')
      .type(context, { parseSpecialCharSequences: false });

  answers.forEach(
    ({
      name,
      status,
      operation,
      field,
      open,
      title,
      fill,
      quotationContext,
    }) => {
      it(`Should [${name}] quotation successfully`, () => {
        const quotation = { ...SingleQuotationResponse.data.quotation, status };
        cy.intercept('POST', '/graphql', (req) => {
          if (hasOperationName(req, QuotationOperations.GetQuotation)) {
            req.reply({ data: { quotation } });
          }
          if (hasOperationName(req, QuotationOperations.StatusTypes)) {
            req.reply({
              data: { statusTypes: { options: quotationStatusTypes } },
            });
          }
          if (hasOperationName(req, operation)) {
            aliasMutation(req, operation);
            req.reply({ data: { [field]: quotation } });
          }
        });

        cy.get(`a[href="/quotations/?quotationId=${quotation._id}"]`)
          .first()
          .click();
        cy.contains('main button:visible', open).click();
        cy.contains('[role="dialog"] h3', title).should('be.visible');
        fill();
        cy.get('#quotation_configuration input[type="submit"]').click();

        cy.wait(fullAliasMutationName(operation)).then(({ request }) => {
          expect(request.body.variables).to.deep.eq({
            quotationId: quotation._id,
            quotationContext,
          });
        });
        cy.contains('[role="dialog"] h3', title).should('not.exist');
      });
    },
  );
});
