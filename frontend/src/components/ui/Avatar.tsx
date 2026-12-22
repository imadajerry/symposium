import React from 'react';
import classNames from 'classnames';

export const Avatar: React.FC<{ name?: string; size?: 'sm' | 'md'; className?: string }> = ({ name = '?', size = 'md', className }) => (
  <span
    aria-hidden
    className={classNames(
      'inline-flex items-center justify-center rounded-full bg-brand-100 text-brand-700 font-semibold shrink-0',
      size === 'sm' ? 'w-6 h-6 text-xs' : 'w-9 h-9 text-sm', className,
    )}
  >
    {name.trim().charAt(0).toUpperCase() || '?'}
  </span>
);
