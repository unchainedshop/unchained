import { useIntl } from 'react-intl';
import ImageWithFallback from '@/components/ui/ImageWithFallback';

const Logo = ({ width = 41 }: { width?: number }) => {
  const { formatMessage } = useIntl();

  return (
    <div className="dark:brightness-0 dark:invert">
      <ImageWithFallback
        src={process.env.NEXT_PUBLIC_LOGO}
        width={width}
        height={25}
        alt={formatMessage({
          id: 'unchained_logo',
          defaultMessage: 'Unchained Logo',
        })}
      />
    </div>
  );
};

export default Logo;
