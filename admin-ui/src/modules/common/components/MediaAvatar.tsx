import clsx from 'clsx';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import NoImage from '@/components/ui/NoImage';

const MediaAvatar = ({ file, className = '' }) => {
  return (
    <div className={clsx('h-10 w-10 shrink-0', className)}>
      {file ? (
        <ImageWithFallback
          className="relative h-10 w-10 rounded-sm"
          src={file.url}
          width={100}
          height={100}
          alt=""
        />
      ) : (
        <NoImage />
      )}
    </div>
  );
};

export default MediaAvatar;
