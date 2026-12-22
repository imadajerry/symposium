import React from 'react';
import classNames from 'classnames';
import { toneClass, toneForKey } from './tones';

/** Initial-in-a-circle. The colour is derived from the name so people stay recognisable. */
export const Avatar: React.FC<{ name?: string; size?: 'sm' | 'md'; className?: string }> = ({ name = '?', size = 'md', className }) => (
  <span
    aria-hidden
    className={classNames(
      'inline-flex items-center justify-center rounded-full border-ui border-line text-black font-bold shrink-0',
      toneClass[toneForKey(name)], size === 'sm' ? 'w-7 h-7 text-xs' : 'w-9 h-9 text-sm', className,
    )}
  >
    {name.trim().charAt(0).toUpperCase() || '?'}
  </span>
);
