import Link from 'next/link';
import { useIntl } from 'react-intl';
import { Dialog, DialogBackdrop, DialogPanel } from '@headlessui/react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import AccountMenu from './AccountMenu';
import DocumentationLink from './DocumentationLink';
import Logo from './Logo';
import SideNav from './SideNav';
import ThemeToggle from './ThemeToggle';

/** Navigation drawer of small screens. */
const MobileSidebar = ({
  navigation,
  open,
  onClose,
}: {
  navigation: any[];
  open: boolean;
  onClose: () => void;
}) => {
  const { formatMessage } = useIntl();

  return (
    <Dialog
      // stays mounted, so collapsed groups are still collapsed when it reopens
      unmount={false}
      open={open}
      onClose={onClose}
      aria-label={formatMessage({
        id: 'navigation',
        defaultMessage: 'Navigation',
      })}
      className="relative z-40"
    >
      <DialogBackdrop className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm" />

      <div className="fixed inset-0 flex">
        <DialogPanel className="relative mr-14 flex w-full max-w-xs flex-col bg-surface-input shadow-xl">
          <button
            id="close_sidebar"
            type="button"
            onClick={onClose}
            className="absolute top-2 -right-12 flex h-10 w-10 items-center justify-center rounded-full bg-surface text-text-secondary shadow-lg focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
          >
            <span className="sr-only">
              {formatMessage({
                id: 'close_sidebar',
                defaultMessage: 'Close sidebar',
              })}
            </span>
            <XMarkIcon className="h-6 w-6" aria-hidden="true" />
          </button>

          <div className="min-h-0 flex-1 overflow-y-auto pt-5 pb-4">
            <div className="flex shrink-0 items-center px-2">
              <Link
                href="/"
                onClick={onClose}
                className="rounded-md p-1 focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
              >
                <Logo />
              </Link>
            </div>
            <SideNav navigation={navigation} onClick={onClose} />
          </div>
          <div className="flex shrink-0 items-center gap-2 border-t border-border-default p-2">
            <AccountMenu />
            <DocumentationLink />
            <ThemeToggle />
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
};

export default MobileSidebar;
