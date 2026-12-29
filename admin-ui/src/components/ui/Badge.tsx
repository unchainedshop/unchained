import clsx from 'clsx';
import { useIntl } from 'react-intl';
import {
  bgColor,
  textColor,
  borderColor,
  badgeButtonColors,
} from '../../modules/common/data/miscellaneous';

const Dot = ({ className }) => (
  <svg
    className={clsx('-ml-1 mr-1.5 h-2 w-2', className)}
    fill="currentColor"
    viewBox="0 0 8 8"
    aria-hidden="true"
  >
    <circle cx="4" cy="4" r="3" />
  </svg>
);

const RemoveButton = ({ text, onClick, className }) => {
  const { formatMessage } = useIntl();

  return (
    <button
      id="badge-x-button"
      type="button"
      onClick={onClick}
      aria-label={formatMessage(
        { id: 'remove_item', defaultMessage: 'Remove {item}' },
        { item: typeof text === 'string' ? text : '' },
      )}
      className={clsx(
        'ml-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full focus:outline-hidden focus:ring-2 focus:ring-focus-ring',
        className,
      )}
    >
      <svg
        className="h-2 w-2"
        stroke="currentColor"
        fill="none"
        viewBox="0 0 8 8"
        aria-hidden="true"
      >
        <path strokeLinecap="round" strokeWidth="1.5" d="M1 1l6 6m0-6L1 7" />
      </svg>
    </button>
  );
};

const Badge = ({
  text,
  className: classes = '',
  dotted = null,
  color = 'green',
  square = null,
  onClick = null,
}) => {
  const normalizedColor = color?.trim();
  const isRainbow = normalizedColor === 'rainbow';
  const shape = square ? 'rounded-md' : 'rounded-full';

  const content = (
    <>
      {dotted && (
        <Dot
          className={
            isRainbow ? 'text-text-primary' : textColor(normalizedColor, 400)
          }
        />
      )}
      {text}
      {onClick && (
        <RemoveButton
          text={text}
          onClick={onClick}
          className={
            isRainbow
              ? 'text-text-primary hover:bg-surface-raised'
              : `${textColor(normalizedColor, 400)} ${badgeButtonColors(normalizedColor)} focus:text-white`
          }
        />
      )}
    </>
  );

  return (
    <span
      id="badge"
      className={clsx(
        isRainbow
          ? 'inline-flex items-center text-sm font-bold text-text-primary shadow-lg relative p-[2px] bg-gradient-to-r from-rose-500 via-emerald-500 to-sky-500'
          : `inline-flex items-center border ${borderColor(
              normalizedColor,
              400,
            )} px-2.5 py-0.5 text-sm font-medium ${bgColor(
              normalizedColor,
              100,
            )} ${textColor(normalizedColor, 800)}`,
        classes,
        shape,
      )}
    >
      {isRainbow ? (
        <span
          className={clsx(
            'inline-flex items-center bg-surface-raised px-2.5 py-0.5',
            shape,
          )}
        >
          {content}
        </span>
      ) : (
        content
      )}
    </span>
  );
};

export default Badge;
