import clsx from 'clsx';
import type { ElementType, ReactNode } from 'react';
import Link from 'next/link';
import { useIntl } from 'react-intl';
import { ArrowUturnLeftIcon } from '@heroicons/react/24/outline';
import Button from '@/components/ui/Button';
import FormWrapper from './FormWrapper';

const tones = {
  danger: {
    circle: 'bg-rose-100 dark:bg-rose-900',
    text: 'text-danger',
  },
  warning: {
    circle: 'bg-yellow-100 dark:bg-yellow-900',
    text: 'text-yellow-700 dark:text-yellow-400',
  },
  offline: {
    circle: 'bg-orange-100 dark:bg-orange-900',
    text: 'text-orange-700 dark:text-orange-400',
  },
};

/** Main action of a status page that leads to another page. */
export const StatusPageLink = ({
  href,
  icon: Icon,
  children,
}: {
  href: string;
  icon: ElementType;
  children: ReactNode;
}) => (
  <Link
    href={href}
    className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-accent bg-accent px-4 py-2 text-sm font-medium text-text-on-accent hover:bg-accent-hover focus:outline-hidden focus:ring-2 focus:ring-focus-ring focus:ring-offset-2"
  >
    <Icon className="h-5 w-5" aria-hidden="true" />
    {children}
  </Link>
);

interface StatusPageProps {
  title: string;
  /** Short name of the state, e.g. "404 Error". */
  status: string;
  tone: keyof typeof tones;
  icon: ElementType;
  message: string;
  help?: string;
  /** Main action, "Go back" is always offered. */
  children?: ReactNode;
}

/** Full page that explains why the requested page can't be shown. */
const StatusPage = ({
  title,
  status,
  tone,
  icon: Icon,
  message,
  help,
  children,
}: StatusPageProps) => {
  const { formatMessage } = useIntl();
  const { circle, text } = tones[tone];

  return (
    <div className="flex min-h-screen items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-4 text-center">
        <h2 className="text-3xl text-text-primary">{title}</h2>
        <FormWrapper>
          <div className="space-y-6 px-4 pb-5 pt-3 sm:rounded-lg sm:px-10">
            <div className="text-center">
              <div
                className={clsx(
                  'mx-auto flex h-12 w-12 items-center justify-center rounded-full',
                  circle,
                )}
              >
                <Icon className={clsx('h-6 w-6', text)} aria-hidden="true" />
              </div>
              <p
                className={clsx(
                  'mt-4 text-sm font-semibold uppercase tracking-wide',
                  text,
                )}
              >
                {status}
              </p>
              <p className="mt-2 text-base text-text-muted">{message}</p>
              {help && <p className="mt-2 text-sm text-text-muted">{help}</p>}
            </div>

            <div className="mt-6 flex flex-col gap-3">
              {children}
              <Button
                variant="secondary"
                fullWidth
                icon={
                  <ArrowUturnLeftIcon className="h-5 w-5" aria-hidden="true" />
                }
                onClick={() => window.history.back()}
                text={formatMessage({
                  id: 'go_back',
                  defaultMessage: 'Go Back',
                })}
              />
            </div>
          </div>
        </FormWrapper>
      </div>
    </div>
  );
};

export default StatusPage;
