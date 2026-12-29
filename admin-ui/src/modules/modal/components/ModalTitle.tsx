import { createContext, useContext, type ReactNode } from 'react';
import type { DialogTitle } from '@headlessui/react';
import sharedContext from '../../common/utils/sharedContext';

/**
 * The title component of the surrounding `Modal`, empty outside of a dialog. The dialog passes
 * its own one, because the title of a plugin comes from another copy of Headless UI that
 * doesn't know the dialog of the host app.
 */
export const ModalDialogContext = sharedContext(
  'ModalDialogContext',
  createContext<typeof DialogTitle | null>(null),
);

/** Title of a modal's content, it becomes the accessible name of the dialog. */
const ModalTitle = ({
  as: Heading = 'h3',
  className = 'text-lg text-text-primary',
  children,
}: {
  as?: 'h2' | 'h3';
  className?: string;
  children?: ReactNode;
}) => {
  // messages are exported by the SDK and may render without a dialog
  const Title = useContext(ModalDialogContext);

  return Title ? (
    <Title as={Heading} className={className}>
      {children}
    </Title>
  ) : (
    <Heading className={className}>{children}</Heading>
  );
};

export default ModalTitle;
