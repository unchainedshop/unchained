import { useId, useState } from 'react';

const Tooltip = ({ text, children }) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const id = useId();

  const show = () => setShowTooltip(true);
  const hide = () => setShowTooltip(false);

  return (
    <div className="relative">
      <div
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        aria-describedby={showTooltip ? id : undefined}
      >
        {children}
      </div>
      {showTooltip && (
        <div
          id={id}
          role="tooltip"
          className="tooltip absolute z-10 p-2 bg-slate-700 text-white rounded-lg whitespace-nowrap"
        >
          {text}
        </div>
      )}
    </div>
  );
};

export default Tooltip;
