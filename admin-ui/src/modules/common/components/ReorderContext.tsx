import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'react-toastify';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';

interface ReorderContextProps {
  id?: string;
  /** Ids of the sortable items in their current order. */
  items: string[];
  /** Persists the new order. */
  onReorder: (items: string[]) => Promise<unknown>;
  children: ReactNode;
}

/** Drag and drop (pointer and keyboard) for a list that is sorted by hand. */
const ReorderContext = ({
  id,
  items,
  onReorder,
  children,
}: ReorderContextProps) => {
  const { formatMessage } = useIntl();
  const sensors = useSensors(
    // the distance keeps buttons inside of an item clickable
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over) return;

    if (active.id === over.id) {
      toast.info(
        formatMessage({
          id: 'reorder_original',
          defaultMessage: 'Reorder to original location',
        }),
      );
      return;
    }

    try {
      await onReorder(
        arrayMove(
          items,
          items.indexOf(active.id as string),
          items.indexOf(over.id as string),
        ),
      );
      toast.success(
        formatMessage({
          id: 'reorder_success',
          defaultMessage: 'Sorting updated successfully',
        }),
      );
    } catch {
      toast.error(
        formatMessage({
          id: 'fail_reorder',
          defaultMessage: 'Reordering failed, Try again!',
        }),
      );
    }
  };

  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      {children}
    </DndContext>
  );
};

export default ReorderContext;
