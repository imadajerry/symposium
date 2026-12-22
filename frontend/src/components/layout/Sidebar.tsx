import React from 'react';
import classNames from 'classnames';
import { BookOpen, LayoutDashboard, LineChart, LogOut, MessagesSquare, Plus, Shield } from 'lucide-react';
import { useAuth, useData } from '../../context';
import { Avatar, Button, Logo } from '../ui';

export type NavId = 'overview' | 'learning' | 'discussions' | 'insights';

const NAV: Array<{ id: NavId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'learning', label: 'Learning material', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'discussions', label: 'Discussions & Q&A', icon: <MessagesSquare className="w-4 h-4" /> },
  { id: 'insights', label: 'Insights', icon: <LineChart className="w-4 h-4" /> },
];

interface SidebarProps {
  active: NavId;
  onNavigate: (id: NavId) => void;
  onAddCourse?: () => void;
  onAdminClick?: () => void;
}

/** Left rail: brand, subject switcher, section navigation, current user. */
export const Sidebar: React.FC<SidebarProps> = ({ active, onNavigate, onAddCourse, onAdminClick }) => {
  const { user, logout } = useAuth();
  const { courses, activeCourseId, setActiveCourseId } = useData();

  return (
    <aside className="w-64 shrink-0 bg-header text-header-ink flex flex-col h-screen sticky top-0">
      <div className="px-5 h-16 flex items-center"><Logo /></div>

      <div className="px-3 mt-2">
        <div className="flex items-center justify-between px-2 mb-2">
          <p className="text-[11px] uppercase tracking-widest opacity-60">Subjects</p>
          {onAddCourse && (
            <button onClick={onAddCourse} aria-label="Add course" className="p-1 rounded hover:bg-white/10"><Plus className="w-4 h-4" /></button>
          )}
        </div>
        <ul className="space-y-0.5 max-h-56 overflow-y-auto">
          {courses.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => setActiveCourseId(c.id)}
                className={classNames('w-full text-left px-3 py-2 rounded-ctl text-sm truncate transition-colors',
                  c.id === activeCourseId ? 'bg-white/15 font-semibold' : 'opacity-80 hover:bg-white/10')}
              >{c.title}</button>
            </li>
          ))}
          {courses.length === 0 && <li className="px-3 py-2 text-sm opacity-60">No subjects yet</li>}
        </ul>
      </div>

      <nav className="px-3 mt-6 space-y-0.5" aria-label="Sections">
        {NAV.map((n) => (
          <button
            key={n.id}
            onClick={() => onNavigate(n.id)}
            aria-current={active === n.id ? 'page' : undefined}
            className={classNames('w-full flex items-center gap-3 px-3 py-2 rounded-ctl text-sm font-medium transition-colors',
              active === n.id ? 'bg-accent text-ink' : 'opacity-85 hover:bg-white/10')}
          >{n.icon}{n.label}</button>
        ))}
      </nav>

      <div className="mt-auto p-3 border-t border-white/15">
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar name={user?.name} size="sm" />
          <div className="min-w-0 leading-tight">
            <p className="text-sm font-medium truncate">{user?.name}</p>
            <p className="text-xs opacity-60 capitalize">{user?.role}</p>
          </div>
        </div>
        <div className="flex gap-1 mt-1">
          {user?.role === 'admin' && onAdminClick && (
            <Button variant="ghost" size="sm" className="!text-inherit hover:!bg-white/10 flex-1" icon={<Shield className="w-4 h-4" />} onClick={onAdminClick}>Admin</Button>
          )}
          <Button variant="ghost" size="sm" className="!text-inherit hover:!bg-white/10 flex-1" icon={<LogOut className="w-4 h-4" />} onClick={logout}>Log out</Button>
        </div>
      </div>
    </aside>
  );
};
