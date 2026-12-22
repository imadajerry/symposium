import React from 'react';
import classNames from 'classnames';

export const ProgressBar: React.FC<{ value: number; tone?: 'ink' | 'brand' | 'success' | 'warning' | 'danger'; className?: string }> = ({
  value, tone = 'ink', className,
}) => {
  const fill = { ink: 'bg-black', brand: 'bg-sky', success: 'bg-mint', warning: 'bg-accent', danger: 'bg-coral' }[tone];
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={classNames('h-3 rounded-full border-ui border-line bg-surface overflow-hidden', className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={classNames('h-full border-r-ui border-line', fill)} style={{ width: `${pct}%` }} />
    </div>
  );
};

type StatTone = 'surface' | 'yellow' | 'sky' | 'coral' | 'mint' | 'ink';
const statTone: Record<StatTone, string> = {
  surface: 'bg-surface text-ink',
  yellow: 'bg-accent text-black',
  sky: 'bg-sky text-black',
  coral: 'bg-coral text-black',
  mint: 'bg-mint text-black',
  ink: 'bg-ink text-canvas',
};

interface StatProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ReactNode;
  progress?: number;
  tone?: StatTone;
  className?: string;
}

/** Bento tile with a headline number. */
export const Stat: React.FC<StatProps> = ({ label, value, hint, icon, progress, tone = 'surface', className }) => (
  <div className={classNames('rounded-card p-5 border-ui border-line shadow-card flex flex-col', statTone[tone], className)}>
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-bold uppercase tracking-wider opacity-80">{label}</p>
      {icon && <span className="opacity-90">{icon}</span>}
    </div>
    <p className="mt-2 text-4xl font-bold font-display tracking-tight">{value}</p>
    {progress !== undefined && (
      <div className="mt-3 h-3 rounded-full border-ui border-current/60 bg-white/20 overflow-hidden">
        <div className="h-full bg-current" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
      </div>
    )}
    {hint && <p className="mt-auto pt-2 text-xs opacity-80">{hint}</p>}
  </div>
);
