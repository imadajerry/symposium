import React from 'react';
import classNames from 'classnames';
import { Bot, ChevronLeft, LogOut, Shield } from 'lucide-react';
import { useAuth } from '../../context';
import { NAV } from './nav';
import type { NavId } from './nav';
import { Avatar, Logo, ThemeToggle } from '../ui';
import { AlertBell } from '../Notices';

interface TopBarProps {
  /** Title of the open subject. Undefined on the home screen, where the menu is hidden. */
  subjectTitle?: string;
  active: NavId;
  onNavigate: (id: NavId) => void;
  onHome: () => void;
  /** To-do counts shown beside menu items, e.g. unanswered questions. */
  badges?: Partial<Record<NavId, number>>;
  onAdminClick?: () => void;
  onToggleAi: () => void;
}

/** The only navigation: logo (home), a few menu items, the AI assistant, and the person. */
const TopBar: React.FC<TopBarProps> = ({ subjectTitle, active, onNavigate, onHome, badges = {}, onAdminClick, onToggleAi }) => {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-30 bg-canvas/95 backdrop-blur border-b-ui border-line/60">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-3">
        <button onClick={onHome} aria-label="All subjects" className="flex items-center gap-2 min-w-0">
          {subjectTitle ? <ChevronLeft className="w-5 h-5 text-ink-muted shrink-0" /> : null}
          <Logo showName={!subjectTitle} />
          {subjectTitle && <span className="font-display font-semibold truncate max-w-[8.5rem] sm:max-w-[16rem]">{subjectTitle}</span>}
        </button>
        <div className="flex items-center gap-1.5">
          <button onClick={onToggleAi} className="inline-flex items-center gap-2 h-9 px-3 rounded-ctl border-ui border-line bg-surface text-sm font-semibold hover:bg-surface-muted">
            <Bot className="w-4 h-4" /><span className="hidden sm:inline">Ask AI</span>
          </button>
          <AlertBell />
          <ThemeToggle />
          {user?.role === 'admin' && onAdminClick && (
            <button onClick={onAdminClick} aria-label="Admin" title="Admin" className="p-1.5 rounded-ctl text-ink-muted hover:bg-surface-muted hover:text-ink"><Shield className="w-4 h-4" /></button>
          )}
          <span className="hidden md:flex items-center gap-2 pl-2"><Avatar name={user?.name} size="sm" /><span className="text-sm font-medium">{user?.name}</span></span>
          <button onClick={logout} aria-label="Log out" title="Log out" className="p-1.5 rounded-ctl text-ink-muted hover:bg-surface-muted hover:text-ink"><LogOut className="w-4 h-4" /></button>
        </div>
      </div>
      {subjectTitle && (
        <nav aria-label="Subject" className="max-w-6xl mx-auto px-2 sm:px-8 flex overflow-x-auto no-scrollbar">
          {NAV.map((n) => {
            const isActive = n.id === active;
            const count = badges[n.id];
            return (
              <button
                key={n.id}
                onClick={() => onNavigate(n.id)}
                aria-current={isActive ? 'page' : undefined}
                className={classNames(
                  'px-3 sm:px-4 py-3 text-sm font-semibold whitespace-nowrap border-b-[3px] -mb-px transition',
                  isActive ? 'border-brand-600 text-ink' : 'border-transparent text-ink-muted hover:text-ink',
                )}
              >
                {n.label}
                {count ? <span className="ml-1.5 text-xs font-bold text-danger">{count}</span> : null}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
};

export default TopBar;
