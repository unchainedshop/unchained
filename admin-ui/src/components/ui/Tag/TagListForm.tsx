import { useIntl } from 'react-intl';
import Form from '../../../modules/forms/components/Form';
import TagInputField from '../form/TagInputField';
import useForm from '../../../modules/forms/hooks/useForm';
import ModalTitle from '../../../modules/modal/components/ModalTitle';
import SaveAndCancelButtons from '../SaveAndCancelButtons';

const TagListForm = ({ tags, onSubmit, onCancel, selectOptions = [] }) => {
  const { formatMessage } = useIntl();
  const successMessage = formatMessage({
    id: 'tags_updated',
    defaultMessage: 'Tags updated successfully',
  });
  const form = useForm({
    submit: onSubmit,
    successMessage,
    onSubmitSuccess: onCancel,
    initialValues: {
      tags,
    },
  });
  return (
    <Form form={form} id="add_tag_form">
      <ModalTitle className="mb-4 text-lg text-text-primary">
        {formatMessage({ id: 'edit_tags', defaultMessage: 'Edit tags' })}
      </ModalTitle>
      <div>
        <TagInputField
          name="tags"
          id="tags"
          label={formatMessage({ id: 'tags', defaultMessage: 'Tags' })}
          tagList={tags}
          selectOptions={selectOptions}
        />
      </div>
      <div className="border-t border-border-subtle bg-surface-subtle mt-6 -mx-6 -mb-6 px-6">
        <SaveAndCancelButtons onCancel={onCancel} className="justify-end " />
      </div>
    </Form>
  );
};

export default TagListForm;
