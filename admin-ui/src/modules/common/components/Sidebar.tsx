import clsx from 'clsx';
import Link from 'next/link';
import { useIntl } from 'react-intl';
import { Bars4Icon } from '@heroicons/react/24/outline';
import SearchButton from '../../search/components/SearchButton';
import AccountMenu from './AccountMenu';
import DocumentationLink from './DocumentationLink';
import LanguageToggle from './LanguageToggle';
import Logo from './Logo';
import SideNav from './SideNav';
import ThemeToggle from './ThemeToggle';

/** Navigation of wide screens, `MobileSidebar` replaces it on small ones. */
const Sidebar = ({
  navigation,
  narrow,
  onToggleNarrow,
}: {
  navigation: any[];
  narrow: boolean;
  onToggleNarrow: () => void;
}) => {
  const { formatMessage } = useIntl();
  const toggleLabel = narrow
    ? formatMessage({
        id: 'expand_navigation',
        defaultMessage: 'Expand navigation',
      })
    : formatMessage({
        id: 'collapse_navigation',
        defaultMessage: 'Collapse navigation',
      });

  const tools = (
    <>
      <LanguageToggle narrowNav={narrow} />
      <DocumentationLink />
      <ThemeToggle />
    </>
  );

  return (
    <div
      className={clsx(
        'hidden border-r border-border-subtle bg-surface-input text-text-primary md:fixed md:inset-y-0 md:flex md:flex-col',
        narrow ? 'md:w-16' : 'md:w-64 2xl:w-96',
      )}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-10 scrollbar-hide">
        <div
          className={clsx(
            'flex shrink-0 items-center px-2',
            narrow ? 'justify-center' : 'lg:px-4 2xl:px-6',
          )}
        >
          <Link
            href="/"
            className="rounded-md p-1 focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
          >
            <Logo width={narrow ? 25 : 41} />
          </Link>
        </div>
        <SearchButton narrow={narrow} />
        <SideNav navigation={navigation} narrowView={narrow} />
      </div>
      <div
        className={clsx(
          'flex shrink-0 items-center p-2',
          narrow
            ? 'flex-col gap-2'
            : 'gap-2 border-t border-border-subtle lg:px-4 2xl:px-6',
        )}
      >
        <AccountMenu narrow={narrow} />
        {narrow && tools}
      </div>
      <div
        className={clsx(
          'flex shrink-0 items-center justify-center gap-2 p-2',
          !narrow && 'border-t border-border-subtle',
        )}
      >
        <button
          type="button"
          onClick={onToggleNarrow}
          aria-label={toggleLabel}
          aria-expanded={!narrow}
          title={toggleLabel}
          className="rounded-md p-2 text-text-secondary transition-colors hover:bg-surface-raised hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
        >
          <Bars4Icon
            className={clsx('h-6 w-6 transition-transform', {
              'rotate-90': !narrow,
            })}
            aria-hidden="true"
          />
        </button>
        {!narrow && tools}
      </div>
    </div>
  );
};

export default Sidebar;
