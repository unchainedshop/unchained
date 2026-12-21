import Fastify, { LogController } from 'fastify';
import { resolveOrderConfirmationTemplate, startPlatform } from '@unchainedshop/platform';
import { registerBasePlugins } from '@unchainedshop/plugins/presets/base';
import { SendMessagePlugin } from '@unchainedshop/plugins/delivery/send-message';
import { MessagingDirector, pluginRegistry, type TemplateResolver } from '@unchainedshop/core';
import { connect, unchainedLogger } from '@unchainedshop/api/fastify';
import {
  createTicketingPlugin,
  getTicketsText,
  validateTicketOrderPosition,
  withTicketing,
} from '@unchainedshop/ticketing';
import { createTicketWarehousingPlugin } from '@unchainedshop/ticketing/warehousing/ticket';
import { ReimbursementCodePlugin } from '@unchainedshop/ticketing/pricing/discount-reimbursement-code';
import { BoxOfficePlugin } from '@unchainedshop/ticketing/payment/box-office';
import { ticketingAdminPlugin } from '@unchainedshop/ticketing/admin-plugin';
import seed from './seed.ts';

const fastify = Fastify({
  loggerInstance: unchainedLogger('fastify'),
  logController: new LogController({ disableRequestLogging: true }),
  trustProxy: true,
});

try {
  // Register all plugins before starting the platform
  registerBasePlugins();
  // seed.ts creates a send-message delivery provider, which the base preset does not include
  pluginRegistry.register(SendMessagePlugin);

  // Passes module, ticket PDF and wallet routes, magic keys and cancellation e-mails. The example
  // passes no renderers, so the PDF and wallet routes answer 404: see the ticket renderers guide
  // (docs/docs/guides/ticketing-renderers.md) for renderOrderPDF, createAppleWalletPass and
  // createGoogleWalletPass.
  pluginRegistry.register(createTicketingPlugin());

  // The ticket issuer; seed.ts creates the one VIRTUAL warehousing provider that uses it. Without a
  // ticketMeta hook it stores the attendee names of the order position configuration `attendees`
  // (one per seat, e.g. [{ key: "attendees", value: "Ada, Alan" }]) for gate staff.
  pluginRegistry.register(createTicketWarehousingPlugin());

  // Door sales in the Admin UI (Ticketing → Box Office), paid at the counter: only staff with
  // sellAtBoxOffice (the `ticketing` role) get this payment provider, seed.ts creates it.
  pluginRegistry.register(BoxOfficePlugin);

  // Redeems the reimbursement codes cancelTicket / cancelEvent issue with generateDiscount
  // (signed with DISCOUNT_CODE_SECRET)
  pluginRegistry.register(ReimbursementCodePlugin);

  // withTicketing adds the ticketing GraphQL schema, services, actions and the `ticketing` role
  const platform = await startPlatform(
    withTicketing({
      options: {
        orders: {
          // Refuses tickets of cancelled events and applies the sale rules; carts reserve the supply
          validateOrderPosition: validateTicketOrderPosition,
        },
      },
    }),
  );

  // The order confirmation lists the tickets with their date, location, category and attendees
  const confirmationWithTickets: TemplateResolver<{ orderId: string; locale: string }> = async (
    params,
    context,
  ) => {
    const messages = await resolveOrderConfirmationTemplate(params, context);
    const tickets = await getTicketsText(params.orderId, context, { locale: params.locale });
    if (!tickets) return messages;
    return messages.map((message) =>
      message.type === 'EMAIL'
        ? { ...message, input: { ...message.input, text: `${message.input.text}\n${tickets}\n` } }
        : message,
    );
  };
  MessagingDirector.registerTemplate('ORDER_CONFIRMATION', confirmationWithTickets);

  // Mounts the plugin routes (including the ticketing routes) before the Admin UI
  await connect(fastify, platform, {
    allowRemoteToLocalhostSecureCookies: process.env.NODE_ENV !== 'production',
    adminUI: {
      plugins: [ticketingAdminPlugin()],
    },
  });

  await seed(platform.unchainedAPI);

  // Warning: Do not use this in production - creates access token for bulk import API
  const result =
    process.env.NODE_ENV !== 'production' &&
    (await platform.unchainedAPI.modules.users.createAccessToken('admin'));
  if (result) {
    fastify.log.info(`Access token for admin: ${result.token}`);
  }

  await fastify.listen({ host: '::', port: process.env.PORT ? parseInt(process.env.PORT) : 3000 });
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}
