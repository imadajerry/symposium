import React, { useState } from 'react';
import { useAuth, useData } from '../../context';
import NoticesModal from './NoticesModal';
import { formatDue, useNotices } from './useNotices';

/** One quiet line above the roadmap: what is due next. Everything else is behind "All notices". */
const DeadlineLine: React.FC = () => {
  const { canManageCourses } = useAuth();
  const { activeCourseId } = useData();
  const data = useNotices(activeCourseId);
  const [open, setOpen] = useState(false);
  const next = data.upcoming[0];
  const more = data.notices.length > (next ? 1 : 0);

  if (!next && !more && !canManageCourses) return null;

  return (
    <>
      <p className="mb-group flex flex-wrap items-baseline gap-x-4 text-ink-muted">
        {next ? (
          <span><span className="text-ink font-semibold">{next.title}</span> · due {formatDue(next.dueAt!)}</span>
        ) : (
          <span>Nothing due.</span>
        )}
        <button onClick={() => setOpen(true)} className="text-sm font-semibold text-ink underline underline-offset-4 decoration-line hover:decoration-ink">
          {canManageCourses ? 'Post or see notices' : 'All notices'}
        </button>
      </p>
      {open && <NoticesModal data={data} canPost={canManageCourses} onClose={() => setOpen(false)} />}
    </>
  );
};

export default DeadlineLine;
