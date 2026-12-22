import React from 'react';
import classNames from 'classnames';

export interface TabItem<T extends string> { id: T; label: string; icon?: React.ReactNode }

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

export function Tabs<T extends string>({ items, value, onChange, className }: TabsProps<T>) {
  return (
    <div role="tablist" className={classNames('flex items-center gap-1 overflow-x-auto no-scrollbar', className)}>
      {items.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={classNames(
              'inline-flex items-center gap-2 whitespace-nowrap rounded-ctl px-3 py-2 text-sm font-medium transition-colors',
              active ? "bg-brand-600 text-white shadow-sm" : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
            )}
          >
            {t.icon}
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
