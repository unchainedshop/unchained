import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { PaperAirplaneIcon, XCircleIcon } from '@heroicons/react/24/outline';
import useModal from '../../modal/hooks/useModal';
import { toMinorUnit } from '../../product/utils/price.utils';
import QuotationConfigurationForm from '../components/QuotationConfigurationForm';
import useMakeQuotationProposal from './useMakeQuotationProposal';
import useRejectQuotation from './useRejectQuotation';
import useVerifyQuotation from './useVerifyQuotation';

const parseContext = (context?: string) =>
  context ? JSON.parse(context) : null;

/** The dialogs that answer a quotation. Permissions are checked where they are offered. */
const useQuotationActions = (quotation) => {
  const { formatMessage } = useIntl();
  const { setModal } = useModal();
  const { VerifyQuotation } = useVerifyQuotation();
  const { rejectQuotation } = useRejectQuotation();
  const { makeQuotationProposal } = useMakeQuotationProposal();

  const openForm = ({
    onSubmit,
    ...props
  }: {
    onSubmit: (values: any) => Promise<unknown>;
    headerText: string;
    submitButtonText: string;
    successMessage: string;
    icon?: ReactNode;
    withProposalFields?: boolean;
    currencyDecimals?: number;
  }) =>
    setModal(
      <QuotationConfigurationForm
        {...props}
        onSubmit={async (values) => {
          await onSubmit(values);
          setModal('');
        }}
        onCancel={() => setModal('')}
      />,
    );

  const verify = () =>
    openForm({
      onSubmit: ({ quotationContext }) =>
        VerifyQuotation({
          quotationId: quotation._id,
          quotationContext: parseContext(quotationContext),
        }),
      successMessage: formatMessage({
        id: 'quotation-verified-successfully',
        defaultMessage: 'Quotation verified successfully',
      }),
      headerText: formatMessage({
        id: 'verify-quotation-quotation',
        defaultMessage: 'Verify quotation?',
      }),
      submitButtonText: formatMessage({
        id: 'verify-quotation-submit',
        defaultMessage: 'Verify',
      }),
    });

  const reject = () =>
    openForm({
      onSubmit: ({ quotationContext }) =>
        rejectQuotation({
          quotationId: quotation._id,
          quotationContext: parseContext(quotationContext),
        }),
      successMessage: formatMessage({
        id: 'quotation-rejection-successfully',
        defaultMessage: 'Quotation rejected successfully',
      }),
      headerText: formatMessage({
        id: 'reject-quotation-quotation',
        defaultMessage: 'Reject quotation?',
      }),
      submitButtonText: formatMessage({
        id: 'reject-quotation-submit',
        defaultMessage: 'Reject',
      }),
      icon: (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-100 sm:mx-0 sm:h-10 sm:w-10">
          <XCircleIcon className="h-6 w-6 text-rose-600" />
        </div>
      ),
    });

  const propose = () => {
    const currencyDecimals = quotation.currency?.decimals ?? 2;
    return openForm({
      withProposalFields: true,
      currencyDecimals,
      onSubmit: ({
        quotationContext,
        price,
        quantity,
        isNetPrice,
        isTaxable,
      }) => {
        const context = {
          ...parseContext(quotationContext),
          ...(price && {
            price: toMinorUnit(price, currencyDecimals),
            isNetPrice,
            isTaxable,
          }),
          ...(quantity && { quantity: Number(quantity) }),
        };
        return makeQuotationProposal({
          quotationId: quotation._id,
          quotationContext: Object.keys(context).length ? context : null,
        });
      },
      successMessage: formatMessage({
        id: 'quotation-quoted-successfully',
        defaultMessage: 'Quoted successfully',
      }),
      headerText: formatMessage({
        id: 'make-proposal-header',
        defaultMessage: 'Make quotation proposal',
      }),
      submitButtonText: formatMessage({
        id: 'process-quotation-submit',
        defaultMessage: 'Mark as processed',
      }),
      icon: (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-200 sm:mx-0 sm:h-10 sm:w-10 mr-3">
          <PaperAirplaneIcon className="h-6 w-6 text-slate-950" />
        </div>
      ),
    });
  };

  return { verify, reject, propose };
};

export default useQuotationActions;
