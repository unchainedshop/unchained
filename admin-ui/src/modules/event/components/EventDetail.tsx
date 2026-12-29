import { useIntl } from 'react-intl';
import Accordion from '@/components/ui/Accordion/Accordion';
import AccordionHeader from '@/components/ui/Accordion/AccordionHeader';
import Badge from '@/components/ui/Badge';
import JSONView from '@/components/ui/JSONView';
import NoData from '@/components/ui/NoData';

import useFormatDateTime from '../../common/utils/useFormatDateTime';

const EventDetail = ({ event }) => {
  const { formatMessage } = useIntl();
  const { formatDateTime } = useFormatDateTime();

  const dataEvent = {
    header: (
      <AccordionHeader
        name={formatMessage({ id: 'payload', defaultMessage: 'Payload' })}
      />
    ),
    body: event?.payload ? (
      <JSONView
        disabled
        value={JSON.stringify(event.payload, null, 2)}
        className="bg-surface-input dark:text-slate-200 mt-1 block w-full max-w-full rounded-md border-1 resize-none border-border-default shadow-xs sm:text-sm"
      />
    ) : (
      <NoData
        className="bg-surface-input rounded-lg capitalize border border-border-default"
        message={formatMessage({
          id: `no_payload`,
          defaultMessage: 'Payload',
        })}
      />
    ),
  };

  const headerCSS =
    'inline-flex items-center justify-between w-full px-4 py-2 rounded-lg border border-border-default shadow-md text-sm font-medium text-text-secondary hover:bg-surface-raised focus:z-10 focus:outline-hidden focus:ring-2 focus:ring-focus-ring  ';

  return (
    <>
      <div className="mt-5 rounded-lg border border-border-default p-4 shadow-sm sm:p-6 lg:p-8">
        <div className="flex flex-wrap justify-between gap-x-4">
          <div className="my-1 pb-1 text-sm  font-semibold">
            {formatMessage({
              id: 'type_colon',
              defaultMessage: 'Type:',
            })}
            <span className="ml-2">
              <Badge text={event.type} square className="p-2" color="slate" />
            </span>
          </div>
          <div className="my-1 pb-1 font-mono text-lg">
            <span className="ml-2 font-semibold">
              {formatDateTime(new Date(event?.created), {
                dateStyle: 'short',
                timeStyle: 'short',
              })}
            </span>
          </div>
        </div>
        <div>
          <Accordion data={[dataEvent]} headerCSS={headerCSS} />
        </div>
      </div>
    </>
  );
};

export default EventDetail;
