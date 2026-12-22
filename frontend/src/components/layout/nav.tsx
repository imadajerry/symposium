import React from 'react';
import { BookOpen, LayoutDashboard, LineChart, MessagesSquare, Users } from 'lucide-react';

export type NavId = 'overview' | 'learning' | 'discussions' | 'peers' | 'insights';

export const NAV: Array<{ id: NavId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'learning', label: 'Learning material', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'discussions', label: 'Q&A', icon: <MessagesSquare className="w-4 h-4" /> },
  { id: 'peers', label: 'Peer threads', icon: <Users className="w-4 h-4" /> },
  { id: 'insights', label: 'Insights', icon: <LineChart className="w-4 h-4" /> },
];

