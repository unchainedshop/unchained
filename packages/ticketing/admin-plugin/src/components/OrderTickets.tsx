import Link from 'next/link';
import { useIntl } from 'react-intl';
import { Table } from '@unchainedshop/admin-ui/ui';
import useOrderTickets from '../hooks/useOrderTickets.ts';
import { useFormatDateTime } from '../utils/misc.ts';
import TicketStatusBadge from './TicketStatusBadge.tsx';

// An exchanged ticket shows as cancelled on its old date, its replacement as valid on the new one.
const OrderTickets = ({ order }) => {
  const { formatMessage } = useIntl();
  const { formatDateTime } = useFormatDateTime();
  const { tickets } = useOrderTickets(order._id);

  if (!tickets.length) return null;

  return (
    <section>
      <h3 className="mb-4 text-lg font-medium text-text-primary">
        {formatMessage({ id: 'order_tickets', defaultMessage: 'Tickets' })}
      </h3>
      <Table className="min-w-full">
        <Table.Row header>
          <Table.Cell>{formatMessage({ id: 'ticket_number', defaultMessage: 'Ticket #' })}</Table.Cell>
          <Table.Cell>{formatMessage({ id: 'ticket_event', defaultMessage: 'Event' })}</Table.Cell>
          <Table.Cell>{formatMessage({ id: 'attendee', defaultMessage: 'Attendee' })}</Table.Cell>
          <Table.Cell>{formatMessage({ id: 'ticket_status', defaultMessage: 'Status' })}</Table.Cell>
        </Table.Row>
        {tickets.map((token) => (
          <Table.Row key={token._id}>
            <Table.Cell>
              <Link
                href={`/tokens?tokenId=${token._id}`}
                className="font-medium text-text-primary hover:underline"
              >
                {token.tokenSerialNumber || token._id.slice(-8)}
              </Link>
              {token.quantity > 1 && (
                <span className="ml-1 text-sm text-text-muted">×{token.quantity}</span>
              )}
            </Table.Cell>
            <Table.Cell>
              <div className="text-sm">
                <div className="text-text-primary">{token.product.texts?.title}</div>
                <div className="text-text-muted">
                  {[
                    formatDateTime(token.product.event.startsAt, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }),
                    token.product.event.categoryTitle,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
            </Table.Cell>
            <Table.Cell>
              <span className="text-sm text-text-primary">{token.attendeeName || '-'}</span>
            </Table.Cell>
            <Table.Cell>
              <TicketStatusBadge token={token} />
            </Table.Cell>
          </Table.Row>
        ))}
      </Table>
    </section>
  );
};

export default OrderTickets;
