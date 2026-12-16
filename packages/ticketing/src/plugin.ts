import { WorkerDirector, schedule, type IPlugin } from '@unchainedshop/core';
import ticketingModules from './module.ts';
import type { DiscountCodeHandlers } from './discount-codes.ts';
import setupMagicKey from './magic-key.ts';
import { registerTicketProductionMediaUpload } from './production-services.ts';
import { createTicketingRoutes } from './routes.ts';
import {
  TicketSalesReportWorker,
  configureTicketSalesReportAutoscheduling,
  type TicketSalesReportScheduleOptions,
} from './sales-report-worker.ts';
import { registerTicketingTemplates } from './templates/index.ts';
import {
  RendererTypes,
  registerRenderer,
  type GoogleWalletPassRenderer,
  type PDFRenderer,
  type PassRenderer,
} from './template-registry.ts';
import { REFRESH_WALLET_PASSES_WORK_TYPE, RefreshWalletPassesWorker } from './wallet-passes.ts';

export interface TicketingPluginOptions {
  /** Renders the tickets PDF of an order, served on UNCHAINED_PDF_PRINT_HANDLER_PATH. */
  renderOrderPDF?: PDFRenderer;
  /** Renders the Apple Wallet pass of a ticket, served on APPLE_WALLET_WEBSERVICE_PATH. */
  createAppleWalletPass?: PassRenderer;
  /** Returns the Google Wallet save link of a ticket, redirected to from GOOGLE_WALLET_WEBSERVICE_PATH. */
  createGoogleWalletPass?: GoogleWalletPassRenderer;
  /** Reimbursement code handlers, passed to the passes module unchanged. */
  discountCode?: DiscountCodeHandlers;
  /**
   * Passes and tickets PDFs are cached until the data of their tickets changes. Change this value
   * when a renderer changes, and each of them renders again on its next download.
   */
  rendererVersion?: string;
  /**
   * E-mails the ticket sales report of the previous day with its CSV files on a schedule. Without it
   * the TICKET_SALES_REPORT worker only runs when work is added.
   */
  salesReport?: TicketSalesReportScheduleOptions;
}

/**
 * The ticketing plugin: the passes module, the ticket PDF and wallet routes, the magic-key access
 * rules and the cancellation e-mail defaults. Register it before startPlatform and pass the platform
 * options through withTicketing() for the GraphQL schema and the roles. Routes answer 404 for
 * renderers that are not given. Route paths are read from the environment when this is called.
 */
export function createTicketingPlugin(options: TicketingPluginOptions = {}): IPlugin {
  const {
    renderOrderPDF,
    createAppleWalletPass,
    createGoogleWalletPass,
    discountCode,
    rendererVersion,
    salesReport,
  } = options;

  return {
    key: 'shop.unchained.ticketing',
    label: 'Unchained Ticketing',
    version: '1.0.0',

    // Checked here and not in onRegister: a failing onRegister is only logged and drops the routes.
    module: ({ db, migrationRepository }) => {
      if (!process.env.UNCHAINED_SECRET) {
        throw new Error(
          'Unchained Ticketing needs the UNCHAINED_SECRET environment variable to build the magic keys that give access to orders and tickets.',
          { cause: 'TICKETING_SECRET_MISSING' },
        );
      }
      return {
        passes: ticketingModules.passes.configure({
          db,
          migrationRepository,
          options: { discountCode, rendererVersion },
        }),
      };
    },

    routes: createTicketingRoutes(),

    adapters: [TicketSalesReportWorker, RefreshWalletPassesWorker],

    onRegister: () => {
      if (renderOrderPDF) registerRenderer(RendererTypes.ORDER_PDF, renderOrderPDF);
      if (createAppleWalletPass) registerRenderer(RendererTypes.APPLE_WALLET, createAppleWalletPass);
      if (createGoogleWalletPass) registerRenderer(RendererTypes.GOOGLE_WALLET, createGoogleWalletPass);

      registerTicketingTemplates();
      setupMagicKey();
      if (salesReport) configureTicketSalesReportAutoscheduling(salesReport);
      registerTicketProductionMediaUpload();

      if (createAppleWalletPass || createGoogleWalletPass) {
        WorkerDirector.configureAutoscheduling({
          type: REFRESH_WALLET_PASSES_WORK_TYPE,
          schedule: schedule.parse.cron('*/10 * * * *'),
          retries: 0,
        });
      }
    },

    onShutdown: () => {
      WorkerDirector.disableAutoscheduling(REFRESH_WALLET_PASSES_WORK_TYPE);
    },
  };
}
