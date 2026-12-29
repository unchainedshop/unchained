import { useEffect } from 'react';
import { useIntl } from 'react-intl';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Form from '../../forms/components/Form';
import TextField from '@/components/ui/form/TextField';
import useForm from '../../forms/hooks/useForm';
import useDisplayImageInModal from '../utils/useDisplayImageInModal';
import Button from '@/components/ui/Button';
import { TrashIcon } from '@heroicons/react/20/solid';
import { PencilSquareIcon } from '@heroicons/react/20/solid';
import SaveAndCancelButtons from '@/components/ui/SaveAndCancelButtons';
import FormErrors from '@/components/ui/form/FormErrors';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import DragHandle from './DragHandle';

const MediaListItem = ({
  media,
  mediaText,
  onEdit,
  isEdit,
  onDelete,
  onUpdate,
  id,
}) => {
  const { formatMessage } = useIntl();
  const { displayImageInModal } = useDisplayImageInModal();

  const successMessage = formatMessage({
    id: 'media_updated',
    defaultMessage: 'Media updated',
  });

  const form = useForm({
    submit: onUpdate,
    successMessage,
    initialValues: {
      title: mediaText.title || '',
      subtitle: mediaText.subTitle || '',
    },
  });

  useEffect(() => {
    if (mediaText) form.api.setValues(mediaText);
  }, [mediaText]);

  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className="flex flex-wrap gap-4 rounded-sm"
    >
      <div>
        <button
          type="button"
          onClick={() => displayImageInModal({ url: media?.file?.url })}
          aria-label={formatMessage({
            id: 'enlarge_image',
            defaultMessage: 'Enlarge image',
          })}
          className="cursor-zoom-in rounded-md focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
        >
          <ImageWithFallback
            src={media?.file?.url}
            alt={
              mediaText?.title || mediaText?.subtitle || media?.file?.name || ''
            }
            className="h-36 w-36 flex-none rounded-md object-cover object-center"
            width={100}
            height={100}
          />
        </button>

        {media?.tags && (
          <div className="space-x-2">
            {media.tags.map((tag) => (
              <span
                key={tag}
                className="rounded border px-1 text-sm font-light capitalize text-text-primary shadow-xs dark:shadow-none"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="my-auto flex-1 basis-1/3">
        <Form form={form}>
          <div className="space-y-2 sm:flex sm:flex-col sm:items-start sm:justify-between">
            <div className="flex flex-auto flex-col justify-center space-y-1 text-sm font-medium text-text-primary">
              <h3>
                {isEdit ? (
                  <TextField
                    name="title"
                    label={formatMessage({
                      id: 'title',
                      defaultMessage: 'Title',
                    })}
                  />
                ) : (
                  <>
                    <span>
                      {formatMessage({
                        id: 'media_title',
                        defaultMessage: 'Title:',
                      })}
                    </span>
                    <span className="ml-2">{mediaText?.title}</span>
                  </>
                )}
              </h3>
              <p className="sm:block">
                {isEdit ? (
                  <TextField
                    name="subtitle"
                    label={formatMessage({
                      id: 'subtitle',
                      defaultMessage: 'Subtitle',
                    })}
                  />
                ) : (
                  <>
                    <span>
                      {formatMessage({
                        id: 'media_subtitle',
                        defaultMessage: 'Subtitle:',
                      })}
                    </span>
                    <span className="ml-2">{mediaText?.subtitle}</span>
                  </>
                )}
              </p>
            </div>
            <FormErrors />

            {isEdit && onEdit && (
              <SaveAndCancelButtons
                className="justify-end"
                onCancel={() => onEdit(!isEdit)}
              />
            )}
          </div>
        </Form>
      </div>
      <div className="flex items-center gap-5">
        {!isEdit && onEdit && (
          <Button
            variant="ghost"
            size="xs"
            rounded="full"
            icon={<PencilSquareIcon className="h-5 w-5" />}
            ariaLabel={formatMessage({ id: 'edit', defaultMessage: 'Edit' })}
            onClick={() => onEdit(!isEdit)}
          />
        )}
        <DragHandle {...attributes} {...listeners} />
        {onDelete && (
          <Button
            variant="danger"
            size="xs"
            rounded="full"
            icon={<TrashIcon className="h-5 w-5" />}
            ariaLabel={formatMessage({
              id: 'delete',
              defaultMessage: 'Delete',
            })}
            onClick={() => onDelete(media._id)}
          />
        )}
      </div>
    </li>
  );
};

export default MediaListItem;
