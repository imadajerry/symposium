import React from 'react';
import classNames from 'classnames';
import { Bot, LogOut, Plus, Shield } from 'lucide-react';
import { useAuth, useData } from '../../context';
import { NAV } from './nav';
import type { NavId } from './nav';
import { Avatar, Logo, ThemeToggle, toneClass, toneForIndex } from '../ui';

const initials = (title: string) =>
  title.split(/\s+/).filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

interface ShellProps {
  active: NavId;
  onNavigate: (id: NavId) => void;
  /** To-do counts shown beside nav items (e.g. unanswered questions). */
  badges?: Partial<Record<NavId, number>>;
  onAddCourse?: () => void;
  onAdminClick?: () => void;
  aiOpen: boolean;
  onToggleAi: () => void;
}

/** Slim rail of subjects (far left) + the selected subject's pages. Slack/Discord-style structure, our own look. */
export const SubjectNav: React.FC<ShellProps> = ({ active, onNavigate, badges = {}, onAddCourse, onAdminClick, aiOpen, onToggleAi }) => {
  const { user, logout } = useAuth();
  const { courses, activeCourseId, setActiveCourseId } = useData();
  const course = courses.find((c) => c.id === activeCourseId);

  return (
    <div className="hidden lg:flex h-screen sticky top-0 shrink-0">
      {/* Rail */}
      <nav aria-label="Subjects" className="w-[72px] bg-surface-muted border-r-ui border-line flex flex-col items-center py-3 gap-3">
        <Logo showName={false} />
        <div className="w-8 border-t-ui border-line" />
        <ul className="flex-1 flex flex-col items-center gap-3 overflow-y-auto no-scrollbar py-1">
          {courses.map((c, i) => {
            const selected = c.id === activeCourseId;
            return (
              <li key={c.id} className="relative">
                {selected && <span aria-hidden className="absolute -left-3 top-1.5 h-8 w-1.5 rounded-r bg-ink" />}
                <button
                  onClick={() => setActiveCourseId(c.id)}
                  title={c.title}
                  aria-label={c.title}
                  aria-current={selected ? 'true' : undefined}
                  className={classNames(
                    'w-11 h-11 flex items-center justify-center font-display font-bold text-sm text-black border-ui border-line transition-all',
                    toneClass[toneForIndex(i)],
                    selected ? 'rounded-ctl shadow-btn' : 'rounded-full hover:rounded-ctl opacity-90',
                  )}
                >{initials(c.title)}</button>
              </li>
            );
          })}
          {onAddCourse && (
            <li>
              <button onClick={onAddCourse} aria-label="Add course" title="Add course"
                className="w-11 h-11 rounded-full border-ui border-dashed border-line text-ink-muted hover:text-ink hover:bg-surface flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </button>
            </li>
          )}
        </ul>
        {user?.role === 'admin' && onAdminClick && (
          <button onClick={onAdminClick} aria-label="Admin" title="Admin" className="p-2 rounded-ctl text-ink-muted hover:bg-surface hover:text-ink"><Shield className="w-5 h-5" /></button>
        )}
      </nav>

      {/* Subject pages */}
      <aside className="w-60 bg-canvas border-r-ui border-line flex flex-col">
        <div className="h-16 px-4 flex items-center border-b-ui border-line">
          <h2 className="font-display font-bold text-base truncate">{course?.title ?? 'No subject'}</h2>
        </div>
        <ul className="p-3 space-y-1 flex-1" aria-label="Sections">
          {NAV.map((n) => {
            const count = badges[n.id];
            const isActive = active === n.id;
            return (
              <li key={n.id}>
                <button
                  onClick={() => onNavigate(n.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={classNames(
                    'w-full flex items-center gap-3 px-3 py-2 rounded-ctl border-ui text-sm font-semibold transition',
                    isActive ? 'bg-nav text-nav-ink border-line shadow-btn' : 'border-transparent text-ink-muted hover:bg-surface-muted hover:text-ink',
                  )}
                >
                  {n.icon}
                  <span className="flex-1 text-left">{n.label}</span>
                  {count ? <span className="min-w-5 h-5 px-1.5 rounded-full bg-coral text-black border-ui border-line text-[11px] font-bold flex items-center justify-center">{count}</span> : null}
                </button>
              </li>
            );
          })}
          <li className="pt-2">
            <button
              onClick={onToggleAi}
              aria-pressed={aiOpen}
              className={classNames(
                'w-full flex items-center gap-3 px-3 py-2 rounded-ctl border-ui text-sm font-semibold transition',
                aiOpen ? 'bg-nav text-nav-ink border-line shadow-btn' : 'border-transparent text-ink-muted hover:bg-surface-muted hover:text-ink',
              )}
            ><Bot className="w-4 h-4" /><span className="flex-1 text-left">AI assistant</span></button>
          </li>
        </ul>
        {/* Current user */}
        <div className="p-3 border-t-ui border-line flex items-center gap-2">
          <Avatar name={user?.name} size="sm" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-sm font-semibold truncate">{user?.name}</p>
            <p className="text-xs text-ink-subtle capitalize">{user?.role}</p>
          </div>
          <ThemeToggle />
          <button onClick={logout} aria-label="Log out" title="Log out" className="p-1.5 rounded-ctl text-ink-muted hover:bg-surface-muted hover:text-ink"><LogOut className="w-4 h-4" /></button>
        </div>
      </aside>
    </div>
  );
};
