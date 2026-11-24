import { MessagingDirector } from '@unchainedshop/core';
import { resolveOrderRejectionTemplate } from '../templates/resolveOrderRejectionTemplate.ts';
import { resolveAccountActionTemplate } from '../templates/resolveAccountActionTemplate.ts';
import { resolveForwardDeliveryTemplate } from '../templates/resolveForwardDeliveryTemplate.ts';
import { resolveOrderConfirmationTemplate } from '../templates/resolveOrderConfirmationTemplate.ts';
import { resolveQuotationStatusTemplate } from '../templates/resolveQuotationStatusTemplate.ts';
import { resolveEnrollmentStatusTemplate } from '../templates/resolveEnrollmentStatusTemplate.ts';
import { resolveErrorReportTemplate } from '../templates/resolveErrorReportTemplate.ts';

export const MessageTypes = {
  ACCOUNT_ACTION: 'ACCOUNT_ACTION',
  DELIVERY: 'DELIVERY',
  ORDER_CONFIRMATION: 'ORDER_CONFIRMATION',
  ORDER_REJECTION: 'ORDER_REJECTION',
  QUOTATION_STATUS: 'QUOTATION_STATUS',
  ENROLLMENT_STATUS: 'ENROLLMENT_STATUS',
  ERROR_REPORT: 'ERROR_REPORT',
} as const;

export type MessageTypes = (typeof MessageTypes)[keyof typeof MessageTypes];

export const setupTemplates = () => {
  MessagingDirector.registerTemplate(MessageTypes.ACCOUNT_ACTION, resolveAccountActionTemplate);
  MessagingDirector.registerTemplate(MessageTypes.DELIVERY, resolveForwardDeliveryTemplate);
  MessagingDirector.registerTemplate(MessageTypes.ORDER_CONFIRMATION, resolveOrderConfirmationTemplate);
  MessagingDirector.registerTemplate(MessageTypes.ORDER_REJECTION, resolveOrderRejectionTemplate);
  MessagingDirector.registerTemplate(MessageTypes.QUOTATION_STATUS, resolveQuotationStatusTemplate);
  MessagingDirector.registerTemplate(MessageTypes.ENROLLMENT_STATUS, resolveEnrollmentStatusTemplate);
  MessagingDirector.registerTemplate(MessageTypes.ERROR_REPORT, resolveErrorReportTemplate);
};
