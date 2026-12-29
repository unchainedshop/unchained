import { useIntl } from 'react-intl';
import Button from '@/components/ui/Button';
import { IRoleAction } from '../../../gql/types';
import useAuth from '../../Auth/useAuth';
import StatusProgress from '../../common/components/StatusProgress';
import useStatusTypes from '../../common/hooks/useStatusTypes';
import useQuotationActions from '../hooks/useQuotationActions';
import QuotationDetailHeader from './QuotationDetailHeader';
import QuotationProduct from './QuotationProduct';

const QuotationDetail = ({ quotation }) => {
  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const { statusTypes } = useStatusTypes('QuotationStatus');
  const actions = useQuotationActions(quotation);

  if (!quotation) return null;

  const { status } = quotation;
  const canAnswer = hasRole(IRoleAction.AnswerQuotation);

  const timeline = {
    REQUESTED: {
      id: 1,
      content: 'created',
      visible: true,
      Component: status === 'REQUESTED' && canAnswer && (
        <Button
          size="sm"
          text={formatMessage({
            id: 'verify-quotation-submit',
            defaultMessage: 'Verify',
          })}
          onClick={actions.verify}
        />
      ),
    },
    PROCESSING: {
      id: 2,
      content: 'updated',
      visible: status === 'PROCESSING',
      Component: status === 'PROCESSING' && canAnswer && (
        <Button
          size="sm"
          text={formatMessage({
            id: 'propose_quotation',
            defaultMessage: 'Propose',
          })}
          onClick={actions.propose}
        />
      ),
    },
    PROPOSED: {
      id: 3,
      content: 'updated',
      visible: true,
    },
    REJECTED: {
      id: 4,
      content: 'rejected',
      visible: status !== 'FULFILLED',
      Component: status !== 'FULFILLED' &&
        status !== 'REJECTED' &&
        canAnswer && (
          <Button
            size="sm"
            variant="danger"
            text={formatMessage({
              id: 'reject-quotation-submit',
              defaultMessage: 'Reject',
            })}
            onClick={actions.reject}
          />
        ),
    },
    FULFILLED: {
      id: 5,
      content: 'fulfilled',
      visible: true,
    },
  };

  return (
    <>
      <QuotationDetailHeader quotation={quotation} />
      <StatusProgress
        data={quotation}
        statusTypes={statusTypes}
        timeline={timeline}
      />
      <QuotationProduct quotation={quotation} />
    </>
  );
};

export default QuotationDetail;
