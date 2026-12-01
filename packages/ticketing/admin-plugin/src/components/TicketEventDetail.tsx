import Link from 'next/link';
import { useCallback } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'react-toastify';
import { useModal, DangerMessage } from '@unchainedshop/admin-ui/modal';
import { Badge, BreadCrumbs, Button, PageHeader, Tab } from '@unchainedshop/admin-ui/ui';
import { CommerceForm } from '@unchainedshop/admin-ui/modules/product';
import AttendeeRoster from './AttendeeRoster.tsx';
import EventTokenList from './EventTokenList.tsx';
import TicketEventEditor from './TicketEventEditor.tsx';
import { useVerdictText } from './TicketCheckCard.tsx';
import useCancelTicketDialog from '../hooks/useCancelTicketDialog.tsx';
import useCancelEvent from '../hooks/useCancelEvent.ts';
import useScanTicket from '../hooks/useScanTicket.ts';
import { useAuth } from '@unchainedshop/admin-ui/hooks';
import { describeScanError } from '../utils/scan.ts';
import { useFormatDateTime, generateUniqueId } from '../utils/misc.ts';
import { UNLIMITED } from '../utils/production-form.ts';

// The tabs of a date: its attendees (search, CSV, cancel, redeem), its event details and sale rules,
// and its prices like those of any product.
const DateTab = ({
  selectedView = 'attendees',
  product,
  production,
  canEdit,
  canCancel,
  canRedeem,
  onCancelTicket,
  onRedeemTicket,
}: Record<string, any>) => {
  if (selectedView === 'event' && canEdit) {
    return <TicketEventEditor product={product} production={production} onDone={null} />;
  }
  if (selectedView === 'prices' && canEdit) return <CommerceForm productId={product._id} />;
  if (!product.event?.admissions) return null;
  return (
    <AttendeeRoster
      key={product._id}
      productIds={[product._id]}
      count={product.event.admissions.tickets}
      name={product.texts?.slug || product.texts?.title || product._id}
      withAvatar
    >
      {(tokens) => (
        <EventTokenList
          tokens={tokens}
          onCancelTicket={canCancel ? onCancelTicket : undefined}
          onRedeemTicket={canRedeem ? onRedeemTicket : undefined}
        />
      )}
    </AttendeeRoster>
  );
};

const TicketEventDetail = ({ product }) => {
  const { formatMessage } = useIntl();
  const { formatDateTime } = useFormatDateTime();
  const verdictText = useVerdictText();
  const { setModal } = useModal();
  // The production this date belongs to, if any: it owns the start, category and inherited rules
  const production = product?.proxies?.find((proxy) => proxy?.ticketProduction) ?? null;
  const { cancelEvent } = useCancelEvent();
  const { scanTicket } = useScanTicket();
  const { hasRole } = useAuth();
  const canCancel = hasRole('cancelTicket');
  const canRedeem = hasRole('scanTicket');
  const canEdit = hasRole('manageProducts');
  const supply = product?.contractConfiguration?.supply ?? UNLIMITED;
  const admissions = product?.event?.admissions;

  const formatDate = (date) =>
    date ? formatDateTime(date, { dateStyle: 'full', timeStyle: 'short' }) : '-';
  const formatTime = (date) => (date ? formatDateTime(date, { timeStyle: 'short' }) : '-');

  const onCancelEvent = useCallback(async () => {
    let generateDiscount = false;
    await setModal(
      <DangerMessage
        onCancelClick={() => setModal('')}
        message={
          <>
            {formatMessage({
              id: 'cancel_event_confirmation',
              defaultMessage:
                'Are you sure you want to cancel this event? All tickets will be cancelled.',
            })}
            <label className="mt-3 flex items-center gap-2 text-sm text-text-secondary">
              <input
                type="checkbox"
                className="rounded border-border-default"
                onChange={(e) => {
                  generateDiscount = e.target.checked;
                }}
              />
              {formatMessage({
                id: 'generate_discount_codes',
                defaultMessage: 'Generate discount codes for affected users',
              })}
            </label>
          </>
        }
        onOkClick={async () => {
          setModal('');
          try {
            await cancelEvent({ productId: product._id, generateDiscount });
            toast.success(
              formatMessage({
                id: 'event_cancelled',
                defaultMessage: 'Event cancelled successfully',
              }),
            );
          } catch (e) {
            toast.error(e.message);
          }
        }}
        okText={formatMessage({
          id: 'cancel_event',
          defaultMessage: 'Cancel Event',
        })}
      />,
    );
  }, [product?._id]);

  const onCancelTicket = useCancelTicketDialog();

  const onRedeemTicket = async (tokenId: string) => {
    try {
      await scanTicket({ tokenId, productId: product._id });
      toast.success(
        formatMessage({
          id: 'ticket_redeemed',
          defaultMessage: 'Ticket redeemed successfully',
        }),
      );
    } catch (error) {
      const { title, detail } = verdictText({ code: tokenId, check: describeScanError(error) }, [
        product._id,
      ]);
      toast.error([title, detail].filter(Boolean).join(': '));
    }
  };

  if (!product) return null;

  const isCanceled = product.event?.isCanceled;
  const status = isCanceled ? 'CANCELLED' : product.status;
  const statusColor = isCanceled ? 'rose' : product.status === 'ACTIVE' ? 'emerald' : 'amber';
  const facts = [
    formatDate(product.event?.startsAt),
    product.event?.location,
    product.event?.categoryTitle,
    product.event?.doorsOpenAt &&
      formatMessage(
        { id: 'event_doors_open_at', defaultMessage: 'Doors {time}' },
        { time: formatTime(product.event.doorsOpenAt) },
      ),
    product.event?.endsAt &&
      formatMessage(
        { id: 'event_ends_at', defaultMessage: 'Ends {time}' },
        { time: formatTime(product.event.endsAt) },
      ),
    product.event?.salesStartsAt &&
      formatMessage(
        { id: 'sale_starts_at', defaultMessage: 'Sale starts {date}' },
        { date: formatDate(product.event.salesStartsAt) },
      ),
    product.event?.salesEndsAt &&
      formatMessage(
        { id: 'sale_ends_at', defaultMessage: 'Sale ends {date}' },
        { date: formatDate(product.event.salesEndsAt) },
      ),
  ].filter(Boolean);

  const tabItems = [
    ...(admissions
      ? [
          {
            id: 'attendees',
            title: formatMessage({ id: 'attendees', defaultMessage: 'Attendees' }),
            length: admissions.tickets || undefined,
          },
        ]
      : []),
    ...(canEdit
      ? [
          {
            id: 'event',
            title: formatMessage({ id: 'production_event_tab', defaultMessage: 'Event & sale' }),
          },
          { id: 'prices', title: formatMessage({ id: 'event_prices_tab', defaultMessage: 'Prices' }) },
        ]
      : []),
  ];

  return (
    <div className="mt-5 max-w-full">
      <BreadCrumbs depth={4} currentPageTitle={product.texts?.title} />
      <div className="flex min-w-full flex-wrap items-center justify-between gap-5">
        <PageHeader
          headerText={product.texts?.title || product._id}
          title={`${product.texts?.title || 'Event'} (${product._id})`}
        />
        <div className="flex flex-wrap gap-3">
          <Badge text={status} color={statusColor} square />
          {product.status === 'ACTIVE' && !isCanceled && canCancel && (
            <Button
              variant="danger"
              text={formatMessage({ id: 'cancel_event', defaultMessage: 'Cancel Event' })}
              onClick={onCancelEvent}
            />
          )}
        </div>
      </div>
      <div className="mt-8 flex flex-wrap gap-3 gap-x-10 text-sm text-text-secondary">
        {facts.map((fact) => (
          <span key={fact}>{fact}</span>
        ))}
        {admissions && (
          <span>
            {formatMessage(
              {
                id: 'event_sold_summary',
                defaultMessage:
                  '{sold} sold{supply, select, none {} other { of {supply}}}, {redeemed} redeemed',
              },
              {
                sold: admissions.active,
                supply: supply >= 0 ? String(supply) : 'none',
                redeemed: admissions.redeemed,
              },
            )}
          </span>
        )}
        {production && (
          <Link
            href={`/ext/ticketing/${generateUniqueId(production)}`}
            className="underline hover:text-text-primary"
          >
            {formatMessage(
              { id: 'performance_of_production', defaultMessage: 'Date of the production {title}' },
              { title: production.texts?.title || production._id },
            )}
          </Link>
        )}
      </div>
      {tabItems.length > 0 && (
        <Tab tabItems={tabItems} defaultTab={tabItems[0].id}>
          <DateTab
            {...{
              product,
              production,
              canEdit,
              canCancel,
              canRedeem,
              onCancelTicket,
              onRedeemTicket,
            }}
          />
        </Tab>
      )}
    </div>
  );
};

export default TicketEventDetail;
