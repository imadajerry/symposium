import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button, EmptyState, Field, Input, Modal, Textarea } from '../ui';
import { formatDue } from './useNotices';
import type { useNotices } from './useNotices';

type Notices = ReturnType<typeof useNotices>;

interface Props {
  data: Notices;
  canPost: boolean;
  onClose: () => void;
}

/** All deadlines and notices for the subject. Teachers also get a short form to post one. */
const NoticesModal: React.FC<Props> = ({ data, canPost, onClose }) => {
  const { upcoming, plain, post, remove } = data;
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError('');
    try {
      await post({ title: title.trim(), body: body.trim() || undefined, dueAt: due ? new Date(`${due}T23:59:00`).toISOString() : undefined });
      setTitle(''); setBody(''); setDue('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post that.');
    } finally {
      setBusy(false);
    }
  };

  const Row = ({ id, title: t, body: b, meta }: { id: string; title: string; body?: string | null; meta: string }) => (
    <li className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="font-semibold">{t}</p>
        <p className="text-sm text-ink-muted">{meta}</p>
        {b && <p className="mt-stack text-ink whitespace-pre-line">{b}</p>}
      </div>
      {canPost && <button onClick={() => remove(id)} aria-label={`Remove ${t}`} className="p-1.5 rounded-ctl text-ink-subtle hover:bg-surface-muted hover:text-danger"><Trash2 className="w-4 h-4" /></button>}
    </li>
  );

  return (
    <Modal title="Notices" onClose={onClose}>
      <div className="space-y-group">
        {canPost && (
          <form onSubmit={submit} className="space-y-stack">
            <Field label="Post a notice">{(id) => <Input id={id} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Quiz on Friday" />}</Field>
            {title && (
              <>
                <Field label="Due date" hint="Leave empty for a plain notice.">{(id) => <Input id={id} type="date" value={due} onChange={(e) => setDue(e.target.value)} />}</Field>
                <Field label="Details">{(id) => <Textarea id={id} rows={2} value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />}</Field>
              </>
            )}
            {error && <p className="text-sm text-danger">{error}</p>}
            {title && <Button type="submit" loading={busy}>Post</Button>}
          </form>
        )}
        {upcoming.length > 0 && (
          <section>
            <h3 className="font-display text-lg font-semibold">Due soon</h3>
            <ul className="mt-stack space-y-group">{upcoming.map((n) => <Row key={n.id} id={n.id} title={n.title} body={n.body} meta={`Due ${formatDue(n.dueAt!)}`} />)}</ul>
          </section>
        )}
        {plain.length > 0 && (
          <section>
            <h3 className="font-display text-lg font-semibold">Notices</h3>
            <ul className="mt-stack space-y-group">{plain.map((n) => <Row key={n.id} id={n.id} title={n.title} body={n.body} meta={`${n.authorName}, ${new Date(n.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`} />)}</ul>
          </section>
        )}
        {upcoming.length === 0 && plain.length === 0 && <EmptyState title="Nothing posted yet" description={canPost ? 'Post the first one above.' : 'New notices and deadlines show up here.'} />}
      </div>
    </Modal>
  );
};

export default NoticesModal;
