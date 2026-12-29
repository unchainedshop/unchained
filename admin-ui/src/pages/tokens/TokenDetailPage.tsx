import { IRoleAction } from '../../gql/types';

import useToken from '../../modules/token/hooks/useToken';
import BreadCrumbs from '@/components/ui/BreadCrumbs';
import PageHeader from '@/components/ui/PageHeader';
import { useIntl } from 'react-intl';
import Loading from '@/components/ui/Loading';
import TokenDetail from '../../modules/token/components/TokenDetail';
import ExportToken from '../../modules/accounts/components/ExportToken';
import Button from '@/components/ui/Button';
import { XMarkIcon } from '@heroicons/react/24/outline';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import useInvalidateTicket from '../../modules/token/hooks/useInvalidateTicket';
import { useCallback } from 'react';
import useAuth from '../../modules/Auth/useAuth';

const TokenDetailPage = ({ tokenId }) => {
  const { formatMessage } = useIntl();
  const confirmAction = useConfirmAction();

  const { token, loading } = useToken({ tokenId: tokenId as string });
  const { invalidateTicket } = useInvalidateTicket();
  const { hasRole } = useAuth();

  const onInvalidateToken = useCallback(async () => {
    await confirmAction({
      message: formatMessage({
        id: 'invalidate_token_confirmation',
        defaultMessage:
          'Are you sure you want to invalidate this token? This marks it as redeemed.',
      }),
      okText: formatMessage({
        id: 'invalidate-token',
        defaultMessage: 'Invalidate',
      }),
      onConfirm: () => invalidateTicket({ tokenId }),
      successMessage: formatMessage({
        id: 'token_invalidated',
        defaultMessage: 'Token invalidated successfully',
      }),
    });
  }, [tokenId]);

  if (loading) return <Loading variant="detail" />;
  return (
    <>
      <BreadCrumbs currentPageTitle={token?.tokenSerialNumber} />
      <div className="items-center flex min-w-full justify-between gap-3 flex-wrap">
        <PageHeader
          headerText={formatMessage(
            {
              id: 'token-id',
              defaultMessage: 'Token Serial Number {tokenSerialNumber}',
            },
            { tokenSerialNumber: token?.tokenSerialNumber },
          )}
        >
          {token.status !== 'DECENTRALIZED' &&
            hasRole(IRoleAction.UpdateToken) && (
              <div className="mr-2">
                <ExportToken tokenId={token._id} tokenStatus={token.status} />
              </div>
            )}
        </PageHeader>
        {!token.invalidatedDate &&
        token.isInvalidateable &&
        hasRole(IRoleAction.UpdateToken) ? (
          <Button
            variant="danger"
            icon={<XMarkIcon className="h-5 w-5" />}
            text={formatMessage({
              id: 'invalidate-token',
              defaultMessage: 'Invalidate',
            })}
            onClick={onInvalidateToken}
          />
        ) : null}
      </div>
      <TokenDetail token={token} />
    </>
  );
};

export default TokenDetailPage;
