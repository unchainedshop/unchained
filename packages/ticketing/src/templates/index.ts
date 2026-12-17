import { MessagingDirector, type TemplateResolver } from '@unchainedshop/core';
import { resolveEventCancelledTemplate } from './resolveEventCancelledTemplate.ts';
import { resolveTicketCancelledTemplate } from './resolveTicketCancelledTemplate.ts';
import { resolveTicketSalesReportTemplate } from './resolveTicketSalesReportTemplate.ts';
import { withTicketSection } from './withTicketSection.ts';

export const TicketingMessageTypes = {
  EVENT_CANCELLED: 'EVENT_CANCELLED',
  TICKET_CANCELLED: 'TICKET_CANCELLED',
  TICKET_SALES_REPORT: 'TICKET_SALES_REPORT',
} as const;

export type TicketingMessageTypes = (typeof TicketingMessageTypes)[keyof typeof TicketingMessageTypes];

export {
  resolveEventCancelledTemplate,
  resolveTicketCancelledTemplate,
  resolveTicketSalesReportTemplate,
  withTicketSection,
};

const registerTemplateIfAbsent = (templateName: string, templateResolver: TemplateResolver<any>) => {
  if (MessagingDirector.getTemplate(templateName)) return;
  MessagingDirector.registerTemplate(templateName, templateResolver);
};

const ticketSections = new WeakSet<TemplateResolver<any>>();

const addTicketSectionToOrderConfirmation = () => {
  const resolve = MessagingDirector.getTemplate('ORDER_CONFIRMATION');
  if (!resolve || ticketSections.has(resolve)) return;
  const extended = withTicketSection(resolve as TemplateResolver<any>);
  ticketSections.add(extended);
  MessagingDirector.registerTemplate('ORDER_CONFIRMATION', extended);
};

/**
 * Register the default ticketing e-mail templates (cancellations, sales report) with the shared messaging director.
 * A template the project registered under the same name wins, no matter which one is registered first.
 * ORDER_CONFIRMATION is extended with the tickets of the order; a template the project registers after
 * startPlatform replaces it.
 */
export const registerTicketingTemplates = () => {
  registerTemplateIfAbsent(TicketingMessageTypes.EVENT_CANCELLED, resolveEventCancelledTemplate);
  registerTemplateIfAbsent(TicketingMessageTypes.TICKET_CANCELLED, resolveTicketCancelledTemplate);
  registerTemplateIfAbsent(TicketingMessageTypes.TICKET_SALES_REPORT, resolveTicketSalesReportTemplate);
  addTicketSectionToOrderConfirmation();
};
