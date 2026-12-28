import { z } from 'zod';
import { SortDirection } from '@unchainedshop/utils';
import { OrderDeliveryStatus, OrderPaymentStatus, OrderStatus } from '@unchainedshop/core-orders';

export const PaginationSchema = {
  limit: z.number().int().min(1).max(100).optional().describe('Maximum number of results to return'),
  offset: z.number().int().min(0).optional().describe('Number of results to skip for pagination'),
};

export const SortingSchema = {
  sort: z
    .array(
      z.object({
        key: z.string().describe('Field to sort by'),
        value: z.enum(SortDirection).describe('Sort direction (ASC/DESC)'),
      }),
    )
    .optional()
    .describe('Array of sort options'),
};

export const SearchSchema = {
  queryString: z.string().optional().describe('Search query string for text-based filtering'),
  includeInactive: z
    .boolean()
    .optional()
    .default(true)
    .describe('Whether to include inactive/disabled items'),
};

export const LocalizationTextSchema = z.object({
  locale: z
    .string()
    .min(2)
    .describe(
      'Locale code (e.g., "en-US", "de-CH"). Must match an available language from the shop languages resource. If the language does not exist, prompt the user to add it first. NEVER add it automatically unless explicitly specified by the user.',
    ),
  title: z.string().min(1).describe('Localized title'),
  subtitle: z.string().optional().describe('Optional localized subtitle'),
});

export const DateRangeSchema = {
  from: z.string().datetime().optional().describe('Start date in ISO format'),
  to: z.string().datetime().optional().describe('End date in ISO format'),
};

export const OrderFilterSchema = {
  paymentProviderIds: z.array(z.string()).optional().describe('Filter by payment provider IDs'),
  paymentStatus: z.array(z.enum(OrderPaymentStatus)).optional().describe('Filter by payment statuses'),
  deliveryProviderIds: z.array(z.string()).optional().describe('Filter by delivery provider IDs'),
  deliveryStatus: z
    .array(z.enum(OrderDeliveryStatus))
    .optional()
    .describe('Filter by delivery statuses'),
  status: z.array(z.enum(OrderStatus)).optional().describe('Filter by order statuses'),
};

export const EntityIdSchema = {
  id: z.string().min(1).optional().describe('Entity ID'),
};

export const MediaUrlSchema = {
  url: z.string().url().optional().describe('Media URL'),
};

export function createManagementSchema<T extends readonly string[]>(
  actions: T,
  additionalFields: Record<string, z.ZodType> = {},
) {
  return {
    action: z.enum(actions as any).describe(`Management action: ${actions.join(', ')}`),
    ...PaginationSchema,
    ...SortingSchema,
    ...SearchSchema,
    ...additionalFields,
  };
}

export function createMcpResponse(response) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({ ...response }),
      },
    ],
  };
}

export function createMcpErrorResponse(
  action: string,
  error: Error & { extensions?: { detailMessage?: unknown } },
) {
  const detailMessage = error.extensions?.detailMessage;
  return {
    // Without this a failed tool call is indistinguishable from a successful one: the error only
    // appears inside the text content, so a client - or a model - has to parse prose to notice
    // that nothing happened.
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: `Error in ${action.toLowerCase()}: ${error.message}${detailMessage ? `: ${detailMessage}` : ''}`,
      },
    ],
  };
}
