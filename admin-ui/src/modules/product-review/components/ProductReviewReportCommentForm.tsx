import { useIntl } from 'react-intl';
import Form from '../../forms/components/Form';
import ModalTitle from '../../modal/components/ModalTitle';
import SubmitButton from '@/components/ui/form/SubmitButton';
import TextAreaField from '@/components/ui/form/TextAreaField';
import useForm, {
  OnSubmitSuccessType,
  OnSubmitType,
} from '../../forms/hooks/useForm';

const ProductReviewReportCommentForm = ({
  onSubmit,
  onSubmitSuccess = async () => true,
}: {
  onSubmit: OnSubmitType;
  onSubmitSuccess: OnSubmitSuccessType;
}) => {
  const { formatMessage } = useIntl();
  const successMessage = formatMessage({
    id: 'product_review_added',
    defaultMessage: 'Review added successfully!',
  });

  const form = useForm({
    submit: onSubmit,
    successMessage,
    onSubmitSuccess,
    initialValues: {
      message: '',
    },
  });
  return (
    <Form form={form}>
      <ModalTitle className="mb-4 text-lg text-text-primary">
        {formatMessage({
          id: 'report_review',
          defaultMessage: 'Report review',
        })}
      </ModalTitle>
      <TextAreaField
        rows={3}
        required
        name="message"
        id="message"
        label={formatMessage({
          id: 'message',
          defaultMessage: 'Message',
        })}
      />
      <div className="-mx-6 -mb-6 mt-6 border-t-slate-100 border-t border-t-border-subtle space-y-6 rounded-b-md bg-surface-subtle p-5 text-right">
        <SubmitButton
          label={formatMessage({
            id: 'report-submit',
            defaultMessage: 'Submit',
          })}
        />
      </div>
    </Form>
  );
};

export default ProductReviewReportCommentForm;
