import { ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/20/solid';
import clsx from 'clsx';
import { useState } from 'react';

const AccordionItem = ({
  header,
  body,
  headerCSS = '',
  bodyCSS = '',
  itemContainerCSS = '',
  itemindex = 1,
  hideChevron = false,
}) => {
  const [show, setShow] = useState(false);
  return (
    <div className={clsx('mt-3', itemContainerCSS)} data-itemindex={itemindex}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={show}
        onClick={() => setShow(!show)}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          setShow(!show);
        }}
        className={clsx(
          'relative cursor-pointer border dark:border-slate-800 bg-surface-input text-text-muted hover:bg-surface-raised w-full max-w-full overflow-hidden',
          headerCSS,
        )}
      >
        <div className="w-full">{header}</div>
        {!hideChevron && (
          <span className="px-2">
            {show ? (
              <ChevronUpIcon className="h-5 w-5" />
            ) : (
              <ChevronDownIcon className="h-5 w-5" />
            )}
          </span>
        )}
      </div>

      {show ? (
        <div
          className={clsx(
            'rounded-lg sm:p-4 xl:p-10 relative overflow-visible',
            bodyCSS,
          )}
        >
          {body}
        </div>
      ) : (
        ''
      )}
    </div>
  );
};

export default AccordionItem;
