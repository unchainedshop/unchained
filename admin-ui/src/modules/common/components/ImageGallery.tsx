import { useIntl } from 'react-intl';
import ImageWithFallback from '@/components/ui/ImageWithFallback';

interface ImageGalleryProps {
  media?: { _id: string; file?: { url?: string } }[];
  onSelect: () => void;
}

/** Thumbnails in the header of a detail page, they open the media tab. */
const ImageGallery = ({ media, onSelect }: ImageGalleryProps) => {
  const { formatMessage } = useIntl();

  return (
    <div className="my-5 flex gap-3 overflow-x-auto p-0.5">
      {(media || []).map(({ _id, file }, index) => (
        <button
          key={_id}
          type="button"
          onClick={onSelect}
          aria-label={formatMessage(
            { id: 'show_image', defaultMessage: 'Show image {position}' },
            { position: index + 1 },
          )}
          className="h-16 w-16 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-border-subtle bg-surface-raised focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
        >
          <ImageWithFallback
            src={file?.url}
            alt=""
            width={128}
            height={128}
            className="h-full w-full object-cover"
          />
        </button>
      ))}
    </div>
  );
};

export default ImageGallery;
