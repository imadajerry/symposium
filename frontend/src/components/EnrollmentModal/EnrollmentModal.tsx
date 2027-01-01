import React, { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Course, EnrolledUser, UserSummary } from '../../types';
import { api } from '../../utils/api';
import { logger } from '../../utils/config';
import { Alert, Avatar, Button, Input, Modal, Spinner } from '../ui';

interface EnrollmentModalProps {
  course: Course;
  onClose: () => void;
}

/** Who is in this subject: a plain list, and a search to add more people. */
const EnrollmentModal: React.FC<EnrollmentModalProps> = ({ course, onClose }) => {
  const [enrolled, setEnrolled] = useState<EnrolledUser[]>([]);
  const [results, setResults] = useState<UserSummary[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const notify = (tone: 'success' | 'error', text: string) => {
    setMessage({ tone, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const loadEnrolled = useCallback(async () => {
    try {
      setEnrolled(await api.enrollments(course.id));
    } catch (err) {
      logger.error('Failed to load enrollments', err);
    } finally {
      setLoading(false);
    }
  }, [course.id]);

  useEffect(() => { loadEnrolled(); }, [loadEnrolled]);

  // Search only once the person starts typing.
  useEffect(() => {
    if (!query.trim()) { setResults([]); return; }
    const t = setTimeout(async () => {
      try { setResults(await api.users(query)); } catch (err) { logger.error('Failed to search users', err); }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const run = async (id: string, action: () => Promise<unknown>, ok: string, fail: string) => {
    setBusyId(id);
    try {
      await action();
      await loadEnrolled();
      notify('success', ok);
    } catch (err) {
      logger.error(fail, err);
      notify('error', fail);
    } finally {
      setBusyId(null);
    }
  };

  const enrolledIds = new Set(enrolled.map((e) => e.id));
  const toAdd = results.filter((u) => !enrolledIds.has(u.id));

  const row = (id: string, name: string, email: string, action: React.ReactNode) => (
    <li key={id} className="flex items-center gap-4 py-3">
      <Avatar name={name} />
      <div className="min-w-0 flex-1">
        <p className="font-medium truncate">{name}</p>
        <p className="text-sm text-ink-muted truncate">{email}</p>
      </div>
      {action}
    </li>
  );

  return (
    <Modal title="People" onClose={onClose} size="lg">
      <div className="space-y-group">
        <p className="text-ink-muted -mt-2">{course.title}</p>
        {message && <Alert tone={message.tone}>{message.text}</Alert>}

        <div>
          <Input
            aria-label="Add someone"
            className="h-12"
            placeholder="Add someone: search by name or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {toAdd.length > 0 && (
            <ul className="mt-stack divide-y divide-line/30">
              {toAdd.map((u) =>
                row(u.id, u.name, u.email,
                  <Button size="sm" loading={busyId === u.id}
                    onClick={() => run(u.id, () => api.enroll(course.id, u.id, u.role === 'teacher' ? 'teacher' : 'student'), `${u.name} added`, `Could not add ${u.name}`)}>
                    Add
                  </Button>),
              )}
            </ul>
          )}
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink-muted mb-stack">In this subject ({enrolled.length})</h3>
          {loading ? <Spinner label="Loading…" /> : enrolled.length === 0 ? (
            <p className="text-ink-muted">Nobody yet. Search above to add someone.</p>
          ) : (
            <ul className="divide-y divide-line/30">
              {enrolled.map((m) =>
                row(m.id, m.name, m.email,
                  <>
                    <span className="text-sm text-ink-muted capitalize">{m.enrollmentRole}</span>
                    <button
                      aria-label={`Remove ${m.name}`}
                      disabled={busyId === m.id}
                      onClick={() => run(m.id, () => api.unenroll(course.id, m.id), `${m.name} removed`, `Could not remove ${m.name}`)}
                      className="p-2 rounded-ctl text-ink-subtle hover:text-danger hover:bg-surface-muted disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>),
              )}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default EnrollmentModal;
