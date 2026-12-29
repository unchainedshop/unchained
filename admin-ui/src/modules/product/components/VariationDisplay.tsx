import Badge from '@/components/ui/Badge';
import TableActionsMenu from '../../common/components/TableActionsMenu';

const VariationDisplay = ({ type, variation, onEdit, onDelete }) => {
  return (
    <div className="variation-display bg-surface px-4 py-3 border-b border-border-subtle w-full overflow-x-hidden overflow-y-visible relative hover:outline hover:outline-2 hover:outline-slate-400 dark:hover:outline-slate-500 transition-all">
      <div
        className="flex items-center justify-between w-full gap-4"
        tabIndex={-1}
      >
        <div className="flex items-center gap-4 flex-1 min-w-0 overflow-hidden">
          <div className="flex-shrink-0 text-lg font-semibold text-text-primary truncate">
            {variation?.texts?.title}
          </div>

          {type && (
            <Badge
              text={type}
              color="slate"
              className="rounded-md uppercase text-xs font-medium flex-shrink-0"
            />
          )}

          {variation?.texts?.subtitle && (
            <div className="text-sm text-text-muted truncate">
              {variation?.texts?.subtitle}
            </div>
          )}

          {variation?.options?.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              {variation.options.map((option, index) => (
                <span
                  key={option.value || index}
                  className="inline-flex text-nowrap items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-900 text-text-secondary border border-border-subtle"
                >
                  {option?.texts?.title || option.value}
                </span>
              ))}
            </div>
          )}

          <div className="text-sm text-text-muted font-mono flex-shrink-0">
            ({variation?.key})
          </div>
        </div>

        <div className="flex-shrink-0">
          <TableActionsMenu
            onEdit={onEdit}
            onDelete={() => onDelete(variation._id)}
          />
        </div>
      </div>
    </div>
  );
};

export default VariationDisplay;
