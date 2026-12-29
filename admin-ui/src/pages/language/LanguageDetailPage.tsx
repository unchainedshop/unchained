import { useRouter } from 'next/router';
import { IRoleAction } from '../../gql/types';

import { useIntl } from 'react-intl';

import LanguageForm from '../../modules/language/components/LanguageForm';
import useLanguage from '../../modules/language/hooks/useLanguage';
import useRemoveLanguage from '../../modules/language/hooks/useRemoveLanguage';
import useUpdateLanguage from '../../modules/language/hooks/useUpdateLanguage';
import PageHeader from '@/components/ui/PageHeader';
import BreadCrumbs from '@/components/ui/BreadCrumbs';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import Button from '@/components/ui/Button';
import { XMarkIcon } from '@heroicons/react/24/outline';
import FormWrapper from '../../modules/common/components/FormWrapper';
import Loading from '@/components/ui/Loading';
import useAuth from '../../modules/Auth/useAuth';
import { normalizeLanguageISOCode } from '../../modules/common/utils/utils';

const LanguageDetailPage = ({ languageId }) => {
  const { updateLanguage } = useUpdateLanguage();
  const { push } = useRouter();

  const confirmAction = useConfirmAction();
  const { removeLanguage } = useRemoveLanguage();
  const { language, loading } = useLanguage({
    languageId: languageId as string,
  });
  const { hasRole } = useAuth();

  const { formatMessage, locale } = useIntl();

  const onSubmit = async ({ isoCode, isActive }) => {
    await updateLanguage({
      language: { isoCode, isActive },
      languageId: languageId as string,
    });
    return true;
  };

  const onDelete = async () => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_language_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this language?',
      }),
      okText: formatMessage({
        id: 'delete_language',
        defaultMessage: 'Delete language',
      }),
      onConfirm: () => removeLanguage({ languageId: languageId as string }),
      successMessage: formatMessage({
        id: 'language_deleted',
        defaultMessage: 'Language deleted successfully',
      }),
      onSuccess: () => push('/language'),
    });
  };

  const languageName = normalizeLanguageISOCode(locale, language?.isoCode);

  return (
    <>
      <BreadCrumbs currentPageTitle={languageName} />
      <div className="items-center flex min-w-full justify-between gap-3 flex-wrap">
        <PageHeader headerText={languageName} />
        {hasRole(IRoleAction.ManageLanguages) && (
          <Button
            variant="danger"
            icon={<XMarkIcon className="h-5 w-5" />}
            text={formatMessage({ id: 'delete', defaultMessage: 'Delete' })}
            onClick={onDelete}
          />
        )}
      </div>
      {loading ? (
        <Loading variant="form" />
      ) : (
        <div className="mx-auto mt-6 sm:max-w-xl">
          <FormWrapper>
            <LanguageForm isEdit defaultValue={language} onSubmit={onSubmit} />
          </FormWrapper>
        </div>
      )}
    </>
  );
};

export default LanguageDetailPage;
