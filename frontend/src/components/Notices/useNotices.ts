import { useCallback, useEffect, useState } from 'react';
import { api } from '../../utils/api';
import type { Notice } from './types';

/** Notices and deadlines for one subject, with the upcoming deadline worked out. */
export function useNotices(subjectId: string | null) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [now] = useState(() => Date.now());

  const [tick, setTick] = useState(0);
  const load = useCallback(async () => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    const done = (list: Notice[]) => { if (live) setNotices(list); };
    (subjectId ? api.notices(subjectId).catch(() => []) : Promise.resolve([])).then(done);
    return () => { live = false; };
  }, [subjectId, tick]);

  const post = async (input: { title: string; body?: string; dueAt?: string }) => {
    if (!subjectId) return;
    await api.postNotice(subjectId, input);
    await load();
  };
  const remove = async (id: string) => {
    await api.deleteNotice(id);
    await load();
  };

  const deadlines = notices.filter((n) => n.dueAt).sort((a, b) => +new Date(a.dueAt!) - +new Date(b.dueAt!));
  // Keep today's deadline visible until the end of the day.
  const upcoming = deadlines.filter((n) => +new Date(n.dueAt!) >= now - 86_400_000);
  const plain = notices.filter((n) => !n.dueAt);
  return { notices, upcoming, plain, post, remove };
}

export const formatDue = (iso: string) => {
  const d = new Date(iso);
  const days = Math.round((+new Date(d.getFullYear(), d.getMonth(), d.getDate()) - +new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};
