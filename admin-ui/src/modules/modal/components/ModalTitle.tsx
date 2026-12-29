import { createContext, useContext, type ReactNode } from 'react';
import { DialogTitle } from '@headlessui/react';

/** Tells whether a component renders inside of the `Modal` dialog. */
export const ModalDialogContext = createContext(false);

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
  const isInDialog = useContext(ModalDialogContext);

  return isInDialog ? (
    <DialogTitle as={Heading} className={className}>
      {children}
    </DialogTitle>
  ) : (
    <Heading className={className}>{children}</Heading>
  );
};

export default ModalTitle;
