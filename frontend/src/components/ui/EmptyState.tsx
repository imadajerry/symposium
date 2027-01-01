import React from 'react';

export const EmptyState: React.FC<{ icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode }> = ({
  icon, title, description, action,
}) => (
  <div className="flex flex-col items-center text-center py-12 px-6">
    {icon && <div className="w-12 h-12 rounded-full border-ui border-line bg-accent text-black flex items-center justify-center mb-3">{icon}</div>}
    <p className="text-sm font-bold text-ink font-display">{title}</p>
    {description && <p className="text-sm text-ink-muted mt-1 max-w-sm">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Spinner: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <div className="flex items-center justify-center gap-2 py-10 text-sm text-ink-muted" role="status">
    <span className="w-4 h-4 rounded-full border-2 border-ink border-t-transparent animate-spin" />
    {label}
  </div>
);
