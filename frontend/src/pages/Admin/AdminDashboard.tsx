import React, { useEffect, useState } from 'react';
import { ChevronLeft, Trash2 } from 'lucide-react';
import { Avatar, Button, Select, Spinner } from '../../components/ui';
import { api } from '../../utils/api';
import type { UserSummary, AdminStats } from '../../types';

interface AdminDashboardProps {
  onBack: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBack }) => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [statsData, usersData] = await Promise.all([
        api.adminStats(),
        api.users()
      ]);
      setStats(statsData);
      setUsers(usersData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (userId: string, role: string) => {
    try {
      await api.updateUserRole(userId, role);
      await loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async (userId: string) => {
    if (!confirm('Are you sure you want to delete this user?')) return;
    try {
      await api.deleteUser(userId);
      await loadData();
    } catch {
      alert('Failed to delete user. They might be tied to existing subjects.');
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><Spinner label="Loading admin data…" /></div>;
  }

  const figures: Array<[string, number]> = [
    ['People', stats?.totalUsers || 0],
    ['Courses', stats?.totalSubjects || 0],
    ['Questions', stats?.totalQuestions || 0],
    ['Understanding ratings', stats?.totalUnderstandingEntries || 0],
  ];

  return (
    <div className="min-h-screen max-w-4xl mx-auto px-5 sm:px-8 pt-page pb-40 animate-fade-in">
      <button onClick={onBack} className="flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-ink">
        <ChevronLeft className="w-4 h-4" /> Back
      </button>
      <h1 className="mt-group font-display text-4xl font-semibold tracking-tight">Admin</h1>

      <dl className="mt-section grid grid-cols-2 sm:grid-cols-4 gap-group">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dd className="font-display text-4xl font-semibold tracking-tight">{value}</dd>
            <dt className="mt-1 text-sm text-ink-subtle">{label}</dt>
          </div>
        ))}
      </dl>

      <section className="mt-section">
        <h2 className="font-display text-2xl font-semibold">People</h2>
        <ul className="mt-group space-y-group">
          {users.map((u) => (
            <li key={u.id} className="flex items-center gap-4">
              <Avatar name={u.name} />
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{u.name}</p>
                <p className="text-sm text-ink-muted truncate">{u.email}</p>
              </div>
              <Select aria-label={`Role for ${u.name}`} className="w-32 h-9" value={u.role} onChange={(e) => handleRoleChange(u.id, e.target.value)}>
                <option value="student">Student</option>
                <option value="teacher">Teacher</option>
                <option value="admin">Admin</option>
              </Select>
              <Button variant="ghost" size="sm" aria-label={`Delete ${u.name}`} title="Delete user" onClick={() => handleDelete(u.id)}>
                <Trash2 className="w-4 h-4 text-danger" />
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
