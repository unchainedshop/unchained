import { ReactNode } from 'react';
import SaveAndCancelButtons from '@/components/ui/SaveAndCancelButtons';
import FormErrors from '@/components/ui/form/FormErrors';
import Form from '../../forms/components/Form';
import useForm, { OnSubmitType } from '../../forms/hooks/useForm';
import ModalTitle from '../../modal/components/ModalTitle';

const EnrollmentActionForm = ({
  headerText,
  message,
  submitText,
  initialValues,
  onSubmit,
  onCancel,
  children,
}: {
  headerText: string;
  message?: string;
  submitText: string;
  initialValues: Record<string, any>;
  onSubmit: OnSubmitType;
  onCancel: () => void;
  children: ReactNode;
}) => {
  const form = useForm({
    submit: onSubmit,
    onSubmitSuccess: async () => {
      onCancel();
      return true;
    },
    initialValues,
  });

  return (
    <Form form={form}>
      <ModalTitle>{headerText}</ModalTitle>
      {message && <p className="mt-2 text-sm text-text-secondary">{message}</p>}
      <div className="mt-4 space-y-4">{children}</div>
      <FormErrors />
      <div className="border-t border-border-subtle bg-surface-subtle mt-6 -mx-5 -mb-6">
        <SaveAndCancelButtons
          onCancel={onCancel}
          submitText={submitText}
          className="justify-end"
        />
      </div>
    </Form>
  );
};

export default EnrollmentActionForm;
