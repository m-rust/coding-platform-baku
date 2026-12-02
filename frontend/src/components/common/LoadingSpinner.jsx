const LoadingSpinner = ({ label = 'Loading' }) => {
  return (
    <div className="flex items-center justify-center py-10" role="status" aria-label={label}>
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-rule border-t-accent" />
    </div>
  );
};

export default LoadingSpinner;
