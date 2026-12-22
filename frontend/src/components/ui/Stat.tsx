import React from 'react';
import classNames from 'classnames';

export const ProgressBar: React.FC<{ value: number; tone?: 'brand' | 'success' | 'warning' | 'danger' | 'inverse'; className?: string }> = ({
  value, tone = 'brand', className,
}) => {
  const fill = { inverse: 'bg-white', brand: 'bg-brand-600', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' }[tone];
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={classNames('h-2 rounded-full bg-surface-muted overflow-hidden', className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={classNames('h-full rounded-full transition-all', fill)} style={{ width: `${pct}%` }} />
    </div>
  );
};

interface StatProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ReactNode;
  progress?: number;
  emphasis?: boolean;
}

/** Headline number card. `emphasis` fills it with the brand colour. */
export const Stat: React.FC<StatProps> = ({ label, value, hint, icon, progress, emphasis }) => (
  <div className={classNames('rounded-card p-5 border shadow-card', emphasis ? 'bg-brand-600 text-white border-brand-600' : 'bg-surface border-line')}>
    <div className="flex items-center justify-between">
      <p className={classNames('text-xs font-medium uppercase tracking-wider', emphasis ? 'text-white/75' : 'text-ink-subtle')}>{label}</p>
      {icon && <span className={emphasis ? 'text-white/80' : 'text-brand-600'}>{icon}</span>}
    </div>
    <p className="mt-2 text-3xl font-bold font-display tracking-tight">{value}</p>
    {progress !== undefined && <ProgressBar value={progress} className={classNames('mt-3', emphasis && 'bg-white/25')} tone={emphasis ? 'inverse' : 'brand'} />}
    {hint && <p className={classNames('mt-2 text-xs', emphasis ? 'text-white/75' : 'text-ink-muted')}>{hint}</p>}
  </div>
);
