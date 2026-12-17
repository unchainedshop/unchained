import type { Context } from '@unchainedshop/api';
import { type UnchainedCore } from '@unchainedshop/core';
import ticketingModules, { type TicketingModule, type TicketingOptions } from './module.ts';
import ticketingServices, { type TicketingServices } from './services.ts';
import type { DiscountCodeHandlers } from './discount-codes.ts';
import {
  registerTicketingTemplates,
  TicketingMessageTypes,
  withTicketSection,
} from './templates/index.ts';
import {
  ticketingTypeDefs,
  ticketingResolvers,
  ticketingActions,
  configureTicketingRoles,
  createTicketingRoles,
  isGateTicketHolder,
  GATE_CONTACT_HOURS_BEFORE_START,
  GATE_CONTACT_HOURS_AFTER_START,
  type TicketingRolesOptions,
} from './api/index.ts';

export type TicketingAPI = UnchainedCore & {
  modules: TicketingModule;
  services: TicketingServices;
};

export type TicketingContext = Context & TicketingAPI;

export type {
  TicketingModule,
  TicketingServices,
  TicketingOptions,
  DiscountCodeHandlers,
  TicketingRolesOptions,
};

export {
  RendererTypes,
  type PDFRenderer,
  type PassRenderer,
  type GoogleWalletPassRenderer,
} from './template-registry.ts';
export { createTicketingPlugin, type TicketingPluginOptions } from './plugin.ts';
export {
  withTicketing,
  type WithTicketingOptions,
  type CanAccessTicketEvent,
} from './with-ticketing.ts';
export { getTicketingPaths, type TicketingPaths } from './routes.ts';
export {
  buildTicketsPdfUrl,
  buildWalletPassUrls,
  getTicketAttachments,
  type TicketAttachment,
} from './ticket-delivery.ts';
export {
  TicketEventProperty,
  getTicketEventDetails,
  getTicketEventStart,
  isTicketEventCancelled,
  isTicketCancelled,
  TicketStatus,
  getTicketStatus,
  type TicketEventDetails,
} from './event-details.ts';
export {
  TicketNotRedeemableReason,
  explainEntryRefusal,
  isWithinEntryWindow,
  type EntryWindow,
} from './entry-window.ts';
export {
  buildTicketScanPayload,
  parseTicketScanPayload,
  type TicketScanPayload,
} from './scan-payload.ts';
export {
  TicketingEventTypes,
  registerTicketingEvents,
  type TicketRedeemedEventPayload,
  type TicketCancelledEventPayload,
  type TicketEventCancelledEventPayload,
  type TicketExchangedEventPayload,
} from './events.ts';
export {
  createTicketOrderPositionValidator,
  validateTicketOrderPosition,
  type TicketSaleRules,
  type TicketSaleRulesInput,
  type TicketOrderPositionValidatorOptions,
  type TicketValidationAPI,
} from './validate-order-position.ts';
export {
  getDefaultTicketSaleRules,
  mergeTicketSaleRules,
  readTicketSaleRules,
  TICKET_SALE_RULE_KEYS,
  type TicketSaleTime,
  type UpdateTicketSaleRulesInput,
} from './sale-rules.ts';
export { TICKET_PRODUCTION_TAG, isTicketProduction } from './production.ts';
export { createBoxOfficeSaleRule, inTicketEventScope } from './api/roles.ts';
export {
  findTicketCategoryTitle,
  findTicketPrice,
  findTicketPurchase,
  getTicketDetails,
  type TicketDetails,
  type TicketDetailsOptions,
} from './ticket-details.ts';
export {
  buildTicketSalesReport,
  type TicketSalesReport,
  type TicketSalesReportInput,
  type TicketSalesReportOrder,
  type TicketSalesReportPerformance,
  type TicketSalesReportPaymentProvider,
  type TicketSalesReportTotal,
} from './sales-report.ts';
export { buildSalesReportCsv, toDecimalAmount } from './sales-report-csv.ts';
export {
  TICKET_SALES_REPORT_WORK_TYPE,
  TicketSalesReportWorker,
  configureTicketSalesReportAutoscheduling,
  type TicketSalesReportWorkInput,
  type TicketSalesReportMessagePayload,
  type TicketSalesReportScheduleOptions,
} from './sales-report-worker.ts';
export {
  BOX_OFFICE_PAYMENT_ADAPTER_KEY,
  SELL_AT_BOX_OFFICE_ACTION,
  canSellAtBoxOffice,
  canUserSellAtBoxOffice,
  isBoxOfficeProvider,
  withBoxOfficePaymentProviders,
} from './box-office.ts';

export {
  ticketingServices,
  ticketingModules,
  ticketingTypeDefs,
  ticketingResolvers,
  ticketingActions,
  configureTicketingRoles,
  createTicketingRoles,
  isGateTicketHolder,
  GATE_CONTACT_HOURS_BEFORE_START,
  GATE_CONTACT_HOURS_AFTER_START,
  registerTicketingTemplates,
  TicketingMessageTypes,
  withTicketSection,
};
