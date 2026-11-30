import { useIntl } from 'react-intl';
import { Button, Table } from '@unchainedshop/admin-ui/ui';
import { buyerLabel } from '../utils/attendees.ts';
import { useAuth } from '@unchainedshop/admin-ui/hooks';
import AttendeeRoster from './AttendeeRoster.tsx';
import useCancelTicketDialog from '../hooks/useCancelTicketDialog.tsx';
import TicketStatusBadge from './TicketStatusBadge.tsx';
import BuyerContact from './BuyerContact.tsx';

const eventLabel = (product) => product?.event?.categoryTitle || product?.texts?.title || '-';

const GateAttendeeList = ({
  events,
  busy = false,
  onRedeem,
}: {
  events: any[];
  busy?: boolean;
  onRedeem?: (ticket: any) => void;
}) => {
  const { formatMessage } = useIntl();
  const guest = formatMessage({ id: 'gate_guest', defaultMessage: 'Guest' });
  const severalEvents = events.length > 1;
  const { hasRole } = useAuth();
  const canCancel = hasRole('cancelTicket');
  const onCancel = useCancelTicketDialog();
  const products = new Map(events.map((event) => [event._id, event]));
  const productIds = [...products.keys()];
  const total = events.reduce(
    (sum, { event: { admissions } }) => ({
      tickets: sum.tickets + admissions.tickets,
      active: sum.active + admissions.active,
      redeemed: sum.redeemed + admissions.redeemed,
      cancelled: sum.cancelled + admissions.cancelled,
    }),
    { tickets: 0, active: 0, redeemed: 0, cancelled: 0 },
  );
  return (
    <div className="overflow-hidden rounded-md bg-surface shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-b-border-subtle p-5">
        <div>
          <span className="text-2xl font-bold text-text-primary">{total.redeemed}</span>
          <span className="text-text-muted"> / {total.active} </span>
          <span className="text-sm text-text-muted">
            {formatMessage({ id: 'gate_redeemed', defaultMessage: 'redeemed' })}
          </span>
          {total.cancelled > 0 && (
            <span className="ml-3 text-sm text-text-muted">
              {formatMessage(
                { id: 'gate_cancelled_count', defaultMessage: '{count} cancelled' },
                { count: total.cancelled },
              )}
            </span>
          )}
          {severalEvents && (
            <p className="mt-1 text-sm text-text-muted">
              {events
                .map((event) => {
                  const { redeemed, active } = event.event.admissions;
                  return `${eventLabel(event)} ${redeemed} / ${active}`;
                })
                .join(' · ')}
            </p>
          )}
        </div>
      </div>
      <div className="p-5">
        <AttendeeRoster
          key={JSON.stringify(productIds)}
          productIds={productIds}
          count={total.tickets}
          revision={JSON.stringify(
            events.map(({ event }) => [
              event.admissions.tickets,
              event.admissions.active,
              event.admissions.redeemed,
              event.admissions.cancelled,
            ]),
          )}
          name={events.map((event) => event.texts?.title || event._id).join('-')}
        >
          {(tickets) => (
            <Table className="min-w-full">
              <Table.Row header>
                <Table.Cell>
                  {formatMessage({ id: 'gate_ticket_number', defaultMessage: 'Ticket #' })}
                </Table.Cell>
                {severalEvents && (
                  <Table.Cell>
                    {formatMessage({ id: 'gate_ticket_event', defaultMessage: 'Event' })}
                  </Table.Cell>
                )}
                <Table.Cell>
                  {formatMessage({ id: 'gate_ticket_attendee', defaultMessage: 'Attendee' })}
                </Table.Cell>
                <Table.Cell>
                  {formatMessage({ id: 'gate_ticket_buyer', defaultMessage: 'Buyer' })}
                </Table.Cell>
                <Table.Cell>
                  {formatMessage({ id: 'gate_ticket_status', defaultMessage: 'Status' })}
                </Table.Cell>
                <Table.Cell> </Table.Cell>
              </Table.Row>
              {tickets.map((item) => {
                const token = { ...item, product: products.get(item.product?._id) };
                const buyer = buyerLabel(token.user, guest);
                return (
                  <Table.Row key={token._id}>
                    <Table.Cell>
                      <span className="font-medium text-text-primary">
                        {token.tokenSerialNumber || token._id?.slice(-8)}
                      </span>
                      {token.quantity > 1 && (
                        <span className="ml-1 text-sm text-text-muted">×{token.quantity}</span>
                      )}
                    </Table.Cell>
                    {severalEvents && (
                      <Table.Cell>
                        <span className="text-sm text-text-secondary">{eventLabel(token.product)}</span>
                      </Table.Cell>
                    )}
                    <Table.Cell>
                      <span className="text-sm text-text-primary">{token.attendeeName || '-'}</span>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex flex-col">
                        <span
                          className={
                            buyer === guest ? 'text-sm text-text-muted' : 'text-sm text-text-primary'
                          }
                        >
                          {buyer || '-'}
                        </span>
                        <BuyerContact user={token.user} />
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <TicketStatusBadge token={token} dateStyle="time" />
                    </Table.Cell>
                    <Table.Cell>
                      {token.ticketStatus === 'VALID' && (
                        <div className="flex justify-end gap-2">
                          {canCancel && (
                            <Button
                              variant="danger"
                              size="sm"
                              text={formatMessage({ id: 'cancel_ticket', defaultMessage: 'Cancel' })}
                              onClick={() => onCancel(token._id)}
                            />
                          )}
                          {onRedeem && (
                            <Button
                              variant="success"
                              size="sm"
                              disabled={busy}
                              text={formatMessage({ id: 'gate_redeem', defaultMessage: 'Redeem' })}
                              onClick={() => onRedeem(token)}
                            />
                          )}
                        </div>
                      )}
                    </Table.Cell>
                  </Table.Row>
                );
              })}
            </Table>
          )}
        </AttendeeRoster>
      </div>
    </div>
  );
};

export default GateAttendeeList;
