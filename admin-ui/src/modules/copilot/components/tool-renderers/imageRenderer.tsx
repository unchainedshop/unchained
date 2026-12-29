import Image from 'next/image';
import { useIntl } from 'react-intl';
import ImageWithFallback from '@/components/ui/ImageWithFallback';

/** An image the Copilot generated or the media files it returned. */
const CopilotImage = ({ imageUrl, media, file }: any) => {
  const { formatMessage } = useIntl();

  if (imageUrl) {
    return (
      <Image
        alt={formatMessage({
          id: 'generated_image',
          defaultMessage: 'Generated image',
        })}
        src={imageUrl}
        width={1200}
        height={50}
      />
    );
  }
  const singleMediaURL = file?.url;
  if (singleMediaURL) {
    return (
      <div className="space-y-2">
        <ImageWithFallback
          src={singleMediaURL}
          alt={
            file?.name ||
            formatMessage(
              { id: 'media_file', defaultMessage: 'Media file: {name}' },
              { name: singleMediaURL },
            )
          }
          width={128}
          height={128}
          className="w-100 object-cover rounded shadow"
        />
        <a
          href={singleMediaURL}
          target="_blank"
          className="text-xs font-mono link"
        >
          {singleMediaURL}
        </a>
      </div>
    );
  }
  if (media?.length) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 mb-6">
        {media.map((item) => (
          <div
            key={item.id || item.file?.url}
            className="flex flex-col items-center space-y-2"
          >
            <ImageWithFallback
              src={item?.file?.url}
              alt={
                item.file?.name ||
                formatMessage(
                  { id: 'media_file', defaultMessage: 'Media file: {name}' },
                  { name: item.file?._id || item._id },
                )
              }
              width={128}
              height={128}
              className="w-full h-full object-cover rounded shadow"
            />
            <span className="text-xs text-text-muted break-all font-mono">
              {item._id}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return null;
};

const renderImage = (data: any) => <CopilotImage {...data} />;

export default renderImage;
