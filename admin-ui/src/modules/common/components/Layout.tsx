import clsx from 'clsx';
import { useState, type ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { Bars2Icon } from '@heroicons/react/24/outline';
import AuthWrapper from '../../Auth/AuthWrapper';
import CommandPalette from '../../search/components/CommandPalette';
import SearchButton from '../../search/components/SearchButton';
import { SearchProvider } from '../../search/SearchContext';
import useNavigation from '../hooks/useNavigation';
import DocumentationLink from './DocumentationLink';
import LanguageToggle from './LanguageToggle';
import Logo from './Logo';
import MobileSidebar from './MobileSidebar';
import Sidebar from './Sidebar';
import ThemeToggle from './ThemeToggle';

const LayoutContent = ({ children }: { children: ReactNode }) => {
  const { formatMessage } = useIntl();
  const navigation = useNavigation();
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isNarrow, setIsNarrow] = useState(false);

  return (
    <AuthWrapper>
      <CommandPalette />
      <MobileSidebar
        navigation={navigation}
        open={isMobileNavOpen}
        onClose={() => setIsMobileNavOpen(false)}
      />
      <Sidebar
        navigation={navigation}
        narrow={isNarrow}
        onToggleNarrow={() => setIsNarrow(!isNarrow)}
      />
      <div
        className={clsx(
          'flex flex-1 flex-col',
          isNarrow ? 'md:pl-16' : 'md:pl-64 2xl:pl-96',
        )}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border-subtle bg-surface md:hidden">
          <button
            type="button"
            onClick={() => setIsMobileNavOpen(true)}
            className="inline-flex h-12 w-12 items-center justify-center rounded-md text-text-muted hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-inset focus:ring-focus-ring"
          >
            <span className="sr-only">
              {formatMessage({
                id: 'open_sidebar',
                defaultMessage: 'Open sidebar',
              })}
            </span>
            <Bars2Icon className="h-6 w-6" aria-hidden="true" />
          </button>

          <Logo />

          <div className="flex items-center gap-1 pr-2">
            <SearchButton narrow />
            <LanguageToggle />
            <DocumentationLink />
            <ThemeToggle />
          </div>
        </div>
        <main className="container mx-auto max-w-7xl flex-1 px-4 py-5 pb-20 sm:px-6 md:px-8 md:pt-10 lg:pt-5">
          {children}
        </main>
      </div>
    </AuthWrapper>
  );
};

const Layout = ({ children }: { children: ReactNode }) => (
  <SearchProvider>
    <LayoutContent>{children}</LayoutContent>
  </SearchProvider>
);

export default Layout;
