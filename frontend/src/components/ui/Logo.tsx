import React from 'react';
import classNames from 'classnames';

export const Logo: React.FC<{ size?: 'md' | 'lg'; className?: string }> = ({ size = 'md', className }) => (
  <div className={classNames('flex items-center gap-2.5', className)}>
    <span className={classNames('rounded-ctl bg-brand-600 text-white font-bold flex items-center justify-center', size === 'lg' ? 'w-12 h-12 text-xl' : 'w-9 h-9')}>S</span>
    <span className={classNames('font-display font-bold tracking-tight', size === 'lg' ? 'text-2xl' : 'text-lg')}>Symposium</span>
  </div>
);
