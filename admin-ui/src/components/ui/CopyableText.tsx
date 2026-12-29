import { useState } from 'react';
import { useIntl } from 'react-intl';

// `navigator.clipboard` is missing on pages that are not served over HTTPS
const copyToClipboard = (text: string) => {
  const element = document.createElement('textarea');
  element.value = text;
  element.setAttribute('readonly', '');
  element.style.position = 'absolute';
  element.style.left = '-9999px';
  document.body.appendChild(element);
  const selection = document.getSelection();
  const selected = selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  element.select();
  element.setSelectionRange(0, text.length);
  document.execCommand('copy');
  document.body.removeChild(element);
  if (selected) {
    selection.removeAllRanges();
    selection.addRange(selected);
  }
};

const CopyableText = ({ text }) => {
  const { formatMessage } = useIntl();
  const [isCopied, setIsCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={(event) => {
        copyToClipboard(String(text ?? ''));
        // copying moves the focus into a temporary element
        event.currentTarget.focus();
        setIsCopied(true);
      }}
      onMouseEnter={() => setIsCopied(false)}
      onBlur={() => setIsCopied(false)}
      className="relative inline-flex items-center rounded-md border border-transparent bg-accent px-4 py-2 font-mono text-sm font-medium text-text-on-accent shadow-xs hover:bg-accent-hover focus:outline-hidden focus:ring-2 focus:ring-focus-ring focus:ring-offset-2"
    >
      <span aria-live="polite">
        {isCopied
          ? formatMessage({ id: 'copied', defaultMessage: 'Copied!' })
          : formatMessage({
              id: 'copy_to_clipboard',
              defaultMessage: 'Copy to clipboard',
            })}
      </span>
      <code className="sr-only">{text}</code>
    </button>
  );
};

export default CopyableText;
