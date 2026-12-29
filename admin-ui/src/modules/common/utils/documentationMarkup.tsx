import type { ReactNode } from 'react';

/** Rich text elements of the help texts next to a form or a list. */
const documentationMarkup = {
  ul: (chunks: ReactNode) => <ul className="space-y-2">{chunks}</ul>,
  li: (chunks: ReactNode) => <li className="text-sm">{chunks}</li>,
  strong: (chunks: ReactNode) => (
    <strong className="font-semibold text-text-secondary">{chunks}</strong>
  ),
};

export default documentationMarkup;
