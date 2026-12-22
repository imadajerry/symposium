import React from 'react';
import classNames from 'classnames';

export const Logo: React.FC<{ size?: 'md' | 'lg'; showName?: boolean; className?: string }> = ({ size = 'md', showName = true, className }) => (
  <div className={classNames('flex items-center gap-2.5', className)}>
    <span className={classNames('rounded-ctl border-ui border-line bg-accent text-black font-display font-bold flex items-center justify-center shadow-btn', size === 'lg' ? 'w-12 h-12 text-xl' : 'w-9 h-9')}>S</span>
    {showName && <span className={classNames('font-display font-bold tracking-tight', size === 'lg' ? 'text-2xl' : 'text-lg')}>Symposium</span>}
  </div>
);
