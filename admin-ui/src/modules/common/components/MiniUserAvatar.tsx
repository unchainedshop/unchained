const MiniUserAvatar = ({
  name = '',
  showName = true,
  className = '',
} = {}) => {
  return (
    <div className={`flex-col ${className}`}>
      {name && showName && (
        <p className="text-sm font-medium text-text-secondary group-hover:text-text-primary">
          {name}
        </p>
      )}
    </div>
  );
};

export default MiniUserAvatar;
