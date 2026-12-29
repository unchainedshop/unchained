import type { HTMLAttributes } from 'react';
import { useIntl } from 'react-intl';
import DraggableIcon from '@/components/ui/DraggableIcon';

/** Handle of a sortable item, takes the `attributes` and `listeners` of `useSortable`. */
const DragHandle = (props: HTMLAttributes<HTMLButtonElement>) => {
  const { formatMessage } = useIntl();

  return (
    <button
      type="button"
      {...props}
      aria-label={formatMessage({
        id: 'drag_to_reorder',
        defaultMessage: 'Drag to reorder',
      })}
      className="touch-none cursor-move rounded-sm p-1 focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
    >
      <DraggableIcon />
    </button>
  );
};

export default DragHandle;
