import type { ReactNode } from 'react';
import Link from 'next/link';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { IRoleAction } from '../../../gql/types';
import useAuth from '../../Auth/useAuth';
import DragHandle from '../../common/components/DragHandle';
import TableActionsMenu from '../../common/components/TableActionsMenu';

interface SortableLinkRowProps {
  /** Id of the item in the surrounding `ReorderContext`. */
  id: string;
  href: string;
  onDelete: () => void;
  children: ReactNode;
}

/** Row of an assortment relation: opens the linked entity, can be sorted and removed. */
const SortableLinkRow = ({
  id,
  href,
  onDelete,
  children,
}: SortableLinkRowProps) => {
  const { hasRole } = useAuth();
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="group flex items-center gap-5 rounded-sm border-b border-border-subtle transition-colors duration-200 hover:border-border-default hover:bg-surface-raised"
    >
      <Link
        href={href}
        className="flex min-w-0 flex-auto flex-wrap items-center gap-x-5 gap-y-2 rounded-sm py-4 focus:outline-hidden focus:ring-2 focus:ring-inset focus:ring-focus-ring"
      >
        {children}
      </Link>
      {hasRole(IRoleAction.ManageAssortments) && (
        <div className="flex shrink-0 items-center gap-5">
          <DragHandle {...attributes} {...listeners} />
          <TableActionsMenu onDelete={onDelete} />
        </div>
      )}
    </div>
  );
};

export default SortableLinkRow;
