import React, { useEffect } from 'react';
import classNames from 'classnames';
import { X } from 'lucide-react';

interface ModalProps {
  title: string;
  onClose: () => void;
  size?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const widths = { md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

export const Modal: React.FC<ModalProps> = ({ title, onClose, size = 'md', children, footer }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={classNames('w-full max-h-[90vh] flex flex-col bg-surface border-ui border-line rounded-card shadow-pop animate-fade-in', widths[size])}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b-ui border-line">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-ctl text-ink-muted hover:bg-surface-muted">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 py-3 border-t-ui border-line flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
};
