import localizations from '../../src/i18n/index';
import { CurrencyOperations } from '../mock/currency';
import { DeliveryProvidersTypeResponse } from '../mock/delivery-provider';
import {
  ConfirmOrderResponse,
  DeliverOrderResponse,
  OrderDeliveryStatusResponse,
  OrderListResponse,
  OrderOperations,
  OrderPaymentStatusResponse,
  OrderStatusResponse,
  PaymentProvidersTypeResponse,
  PayOrderResponse,
  RejectOrderResponse,
  SingleOrderOpenResponse,
  SingleOrderResponse,
} from '../mock/order';
import { aliasMutation, fullAliasMutationName } from '../utils/aliasMutation';
import { aliasQuery, fullAliasName } from '../utils/aliasQuery';
import convertURLSearchParamToObj from '../utils/convertURLSearchParamToObj';
import hasOperationName from '../utils/hasOperationName';
const DEFAULT_ORDERS_FILTER = {
  offset: 0,
  includeCarts: false,
  queryString: '',
  sort: [
    {
      key: 'ordered',
      value: 'DESC',
    },
    { key: 'created', value: 'DESC' },
  ],
};

describe('Order', () => {
  beforeEach(() => {
    cy.intercept('POST', '/graphql', (req) => {
      if (hasOperationName(req, OrderOperations.GetOrderList)) {
        aliasQuery(req, OrderOperations.GetOrderList);
        req.reply(OrderListResponse);
      }
      if (hasOperationName(req, OrderOperations.GetSingleOrder)) {
        aliasQuery(req, OrderOperations.GetSingleOrder);
        const { body } = req;
        if (body.variables?.orderId === 'open') {
          req.reply(SingleOrderOpenResponse);
        } else {
          req.reply(SingleOrderResponse);
        }
      }
      if (hasOperationName(req, OrderOperations.StatusTypes)) {
        aliasQuery(req, OrderOperations.StatusTypes);
        const enumName = req.body.variables?.enumName;
        if (enumName === 'OrderStatus') {
          req.reply(OrderStatusResponse);
        } else if (enumName === 'OrderPaymentStatus') {
          req.reply(OrderPaymentStatusResponse);
        } else if (enumName === 'OrderDeliveryStatus') {
          req.reply(OrderDeliveryStatusResponse);
        }
      }
      if (hasOperationName(req, OrderOperations.PaymentProvidersType)) {
        aliasQuery(req, OrderOperations.PaymentProvidersType);
        req.reply(PaymentProvidersTypeResponse);
      }
      if (hasOperationName(req, OrderOperations.DeliveryProvidersType)) {
        aliasQuery(req, OrderOperations.DeliveryProvidersType);
        req.reply(DeliveryProvidersTypeResponse);
      }
      if (hasOperationName(req, OrderOperations.ConfirmOrder)) {
        aliasMutation(req, OrderOperations.ConfirmOrder);
        req.reply(ConfirmOrderResponse);
      }
      if (hasOperationName(req, OrderOperations.RejectOrder)) {
        aliasMutation(req, OrderOperations.RejectOrder);
        req.reply(RejectOrderResponse);
      }
      if (hasOperationName(req, OrderOperations.DeliverOrder)) {
        aliasMutation(req, OrderOperations.DeliverOrder);
        req.reply(DeliverOrderResponse);
      }
      if (hasOperationName(req, OrderOperations.PayOrder)) {
        aliasMutation(req, OrderOperations.PayOrder);
        req.reply(PayOrderResponse);
      }
    });

    cy.visit('/');
    cy.get('a[href="/orders/"]')
      .contains(localizations.en.orders)
      .click({ force: true });

    cy.wait(fullAliasName(OrderOperations.GetOrderList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include(DEFAULT_ORDERS_FILTER);
        expect(response.body).to.deep.eq(OrderListResponse);
      },
    );

    cy.get('h2').should('be.visible');
    cy.location('pathname').should('eq', '/orders/');
    /* cy.wait(fullAliasName(OrderOperations.GetOrderList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          offset: 0,
          includeCarts: false,
          queryString: '',
          sort: [{
            "key": "ordered",
            "value": "DESC"
        }],
        });
        expect(response.body).to.deep.eq(OrderListResponse);
      },
    ); */
  });

  it('Show Navigate to [ORDERS] page successfully', () => {
    cy.location('pathname').should('eq', '/orders/');
    cy.get('tr').should('have.length', 10);
  });

  it('Shows totals with the decimals of their currency', () => {
    const [order] = OrderListResponse.data.orders;
    cy.intercept('POST', '/graphql', (req) => {
      if (hasOperationName(req, CurrencyOperations.GetCurrencyList)) {
        req.reply({
          data: {
            currencies: [
              {
                _id: 'jpy',
                isoCode: 'JPY',
                isActive: true,
                contractAddress: null,
                decimals: 0,
                __typename: 'Currency',
              },
            ],
          },
        });
      }
      if (hasOperationName(req, OrderOperations.GetOrderList)) {
        const total = { ...order.total, amount: 5900, currencyCode: 'JPY' };
        req.reply({
          data: { orders: [{ ...order, total }], ordersCount: 1 },
        });
      }
    });
    cy.visit('/orders/');
    cy.window().then((win) => {
      const yen = new win.Intl.NumberFormat(win.navigator.language, {
        style: 'currency',
        currency: 'JPY',
        maximumFractionDigits: 0,
      })
        .format(5900)
        .replace(/\s/g, ' ');
      cy.contains('td', yen).should('be.visible');
    });
  });

  it('Toggling status toggle should update route', () => {
    cy.location('pathname').should('eq', '/orders/');

    cy.get('button[role="switch"]').click();
    cy.location().should((loc) => {
      expect(loc.pathname).to.eq('/orders/');
      expect(convertURLSearchParamToObj(loc.search)).to.deep.eq({
        includeCarts: 'true',
      });
    });

    cy.wait(fullAliasName(OrderOperations.GetOrderList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;

        expect(request.body.variables).to.deep.include({
          ...DEFAULT_ORDERS_FILTER,
          includeCarts: true,
        });
        expect(response.body).to.deep.eq(OrderListResponse);
      },
    );

    cy.location('pathname').should('eq', '/orders/');
    cy.get('button[role="switch"]').click();

    cy.location().should((loc) => {
      expect(loc.pathname).to.eq('/orders/');
      expect(convertURLSearchParamToObj(loc.search)).to.deep.eq({
        includeCarts: 'false',
      });
    });

    cy.wait(fullAliasName(OrderOperations.GetOrderList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include(DEFAULT_ORDERS_FILTER);
        expect(response.body).to.deep.eq(OrderListResponse);
      },
    );
  });

  it('should update data and route when [SEARCHING] accordingly', () => {
    cy.location('pathname').should('eq', '/orders/');
    cy.get('input#search').type('search');

    cy.wait(fullAliasName(OrderOperations.GetOrderList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          ...DEFAULT_ORDERS_FILTER,
          queryString: 'search',
        });
        expect(response.body).to.deep.eq(OrderListResponse);
      },
    );

    cy.location().should((loc) => {
      expect(loc.pathname).to.eq('/orders/');
      expect(convertURLSearchParamToObj(loc.search)).to.deep.eq({
        queryString: 'search',
      });
    });
    cy.get('input[type="search"]').type(' input');

    cy.wait(fullAliasName(OrderOperations.GetOrderList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          ...DEFAULT_ORDERS_FILTER,
          queryString: 'search input',
        });
        expect(response.body).to.deep.eq(OrderListResponse);
      },
    );

    cy.location().should((loc) => {
      expect(loc.pathname).to.eq('/orders/');
      expect(convertURLSearchParamToObj(loc.search)).to.deep.eq({
        queryString: 'search input',
      });
    });
  });

  it('Should [FILTER] by multiple fields [STATUS & QUERY STRING]', () => {
    cy.location('pathname').should('eq', '/orders/');

    cy.get('button[role="switch"]').click({ multiple: true });

    cy.wait(fullAliasName(OrderOperations.GetOrderList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          ...DEFAULT_ORDERS_FILTER,
          includeCarts: true,
        });
        expect(response.body).to.deep.eq(OrderListResponse);
      },
    );

    cy.get('input[type="search"]').type('s');
    cy.wait(fullAliasName(OrderOperations.GetOrderList)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          ...DEFAULT_ORDERS_FILTER,
          includeCarts: true,
          queryString: 's',
        });
        expect(response.body).to.deep.eq(OrderListResponse);
      },
    );

    cy.location().should((loc) => {
      expect(loc.pathname).to.eq('/orders/');
      expect(convertURLSearchParamToObj(loc.search)).to.deep.eq({
        includeCarts: 'true',
        queryString: 's',
      });
    });
  });

  context('Order Details', () => {
    const { order } = SingleOrderResponse.data;

    beforeEach(() => {
      cy.get(`a[href="/orders/?orderId=${order._id}"]`).first().click();

      cy.wait(fullAliasName(OrderOperations.GetSingleOrder)).then(
        (currentSubject) => {
          const { request, response } = currentSubject;
          expect(request.body.variables).to.deep.include({
            orderId: order._id,
          });
          expect(response.body).to.deep.eq(SingleOrderResponse);
        },
      );

      cy.url().should('include', `/orders/?orderId=${order._id}`);
      cy.get('h2').should('contain.text', localizations.en.order);
    });

    it('Show Navigate to [ORDER DETAIL] page successfully', () => {
      cy.contains(order.orderNumber).should('be.visible');
    });

    it('Show [CONFIRM ORDER ] on order detail page successfully', () => {
      cy.get('button#confirm_order')
        .contains(localizations.en.confirm_order)
        .click({ force: true });

      cy.get('button#alert_ok')
        .contains(localizations.en.confirm_order_alert_button)
        .click({
          force: true,
        });

      cy.wait(fullAliasMutationName(OrderOperations.ConfirmOrder)).then(
        (currentSubject) => {
          expect(currentSubject.request.body.variables).to.deep.include({
            orderId: order._id,
          });
          expect(currentSubject.response.body).to.deep.eq(ConfirmOrderResponse);
        },
      );

      cy.url().should('include', `/orders/?orderId=${order._id}`);
    });

    it('Show cancel [CONFIRM ORDER ] on order detail page successfully', () => {
      cy.get('button#confirm_order')
        .contains(localizations.en.confirm_order)
        .click({ force: true });

      cy.get('button#modal_close').click({
        force: true,
      });

      cy.url().should('include', `/orders/?orderId=${order._id}`);
    });

    it('Show [REJECT ORDER ] on order detail page successfully', () => {
      cy.get('button#reject_order')
        .contains(localizations.en.reject_order)
        .click({ force: true });

      cy.get('button#danger_continue')
        .contains(localizations.en.reject_order_alert_button)
        .click({
          force: true,
        });

      cy.wait(fullAliasMutationName(OrderOperations.RejectOrder)).then(
        (currentSubject) => {
          expect(currentSubject.request.body.variables).to.deep.include({
            orderId: order._id,
          });
          expect(currentSubject.response.body).to.deep.eq(RejectOrderResponse);
        },
      );

      cy.url().should('include', `/orders/?orderId=${order._id}`);
    });

    it('Show cancel [REJECT ORDER ] on order detail page successfully', () => {
      cy.get('button#reject_order')
        .contains(localizations.en.reject_order)
        .click({ force: true });

      cy.get('button#danger_cancel').contains(localizations.en.cancel).click({
        force: true,
      });

      cy.url().should('include', `/orders/?orderId=${order._id}`);
    });

    it('Show [DELIVER ORDER ] on order detail page successfully', () => {
      cy.get('button#deliver')
        .contains(localizations.en.mark_as_delivered)
        .click({ force: true });

      cy.get('button#alert_ok').contains(localizations.en.delivered).click({
        force: true,
      });

      cy.wait(fullAliasMutationName(OrderOperations.DeliverOrder)).then(
        (currentSubject) => {
          expect(currentSubject.request.body.variables).to.deep.include({
            orderId: order._id,
          });
          expect(currentSubject.response.body).to.deep.eq(DeliverOrderResponse);
        },
      );

      cy.url().should('include', `/orders/?orderId=${order._id}`);
    });

    it('Show cancel [DELIVERY ORDER ] on order detail page successfully', () => {
      cy.get('button#deliver')
        .contains(localizations.en.mark_as_delivered)
        .click({ force: true });

      cy.get('button#modal_close').click({
        force: true,
      });

      cy.url().should('include', `/orders/?orderId=${order._id}`);
    });

    it('Show [PAY ORDER ] on order detail page successfully', () => {
      cy.get('button#pay')
        .contains(localizations.en.mark_as_paid)
        .click({ force: true });

      cy.get('button#alert_ok').contains(localizations.en.pay).click({
        force: true,
      });

      cy.wait(fullAliasMutationName(OrderOperations.PayOrder)).then(
        (currentSubject) => {
          expect(currentSubject.request.body.variables).to.deep.include({
            orderId: order._id,
          });
          expect(currentSubject.response.body).to.deep.eq(PayOrderResponse);
        },
      );

      cy.url().should('include', `/orders/?orderId=${order._id}`);
    });

    it('Show cancel [PAY ORDER ] on order detail page successfully', () => {
      cy.get('button#pay')
        .contains(localizations.en.mark_as_paid)
        .click({ force: true });

      cy.get('button#modal_close').click({
        force: true,
      });

      cy.url().should('include', `/orders/?orderId=${order._id}`);
    });
  });

  it('Show [ORDER NUMBER] in detail page successfully', () => {
    const { order } = SingleOrderOpenResponse.data;

    cy.get(`a[href="/orders/?orderId=${order._id}"]`).first().click();

    cy.wait(fullAliasName(OrderOperations.GetSingleOrder)).then(
      (currentSubject) => {
        const { request, response } = currentSubject;
        expect(request.body.variables).to.deep.include({
          orderId: order._id,
        });
        expect(response.body).to.deep.eq(SingleOrderOpenResponse);
      },
    );

    cy.url().should('include', `/orders/?orderId=${order._id}`);
    cy.get('h2').should('be.visible');
  });
});
