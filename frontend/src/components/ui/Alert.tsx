import React from 'react';
import classNames from 'classnames';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

type Tone = 'info' | 'success' | 'error';

const styles: Record<Tone, { box: string; Icon: typeof Info }> = {
  info: { box: 'bg-sky text-black', Icon: Info },
  success: { box: 'bg-mint text-black', Icon: CheckCircle2 },
  error: { box: 'bg-coral text-black', Icon: AlertCircle },
};

export const Alert: React.FC<{ tone?: Tone; className?: string; children: React.ReactNode }> = ({
  tone = 'info', className, children,
}) => {
  const { box, Icon } = styles[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={classNames('flex items-start gap-2 rounded-ctl border-ui border-line px-3 py-2.5 text-sm font-medium', box, className)}>
      <Icon className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
};
