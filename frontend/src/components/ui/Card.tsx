import React from 'react';
import classNames from 'classnames';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export const Card: React.FC<CardProps> = ({ padded = true, className, ...rest }) => (
  <div className={classNames('bg-surface border border-line rounded-card shadow-card', padded && 'p-5', className)} {...rest} />
);

interface CardHeaderProps {
  title: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const CardHeader: React.FC<CardHeaderProps> = ({ title, icon, action, className }) => (
  <div className={classNames('flex items-center justify-between gap-3 px-5 py-4 border-b border-line', className)}>
    <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
      {icon && <span className="text-brand-600">{icon}</span>}
      {title}
    </h2>
    {action}
  </div>
);
