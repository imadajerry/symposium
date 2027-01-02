import React, { useCallback, useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import { Check, MoreHorizontal, Send, ThumbsUp } from 'lucide-react';
import { useAuth, useData } from '../../context';
import { api } from '../../utils/api';
import type { DiscussionPost, DiscussionReply } from '../../types';
import { Alert, Avatar, Button, Input, Select, Spinner } from '../ui';

const ago = (iso: string): string => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days < 30 ? `${days} d ago` : new Date(iso).toLocaleDateString();
};

interface ActionsProps {
  canDelete: boolean;
  canReport: boolean;
  canDismiss: boolean;
  onDelete: () => void;
  onReport: () => void;
  onDismiss: () => void;
}

/** One quiet "more" button; the rarely used actions stay out of sight until asked for. */
const Actions: React.FC<ActionsProps> = ({ canDelete, canReport, canDismiss, onDelete, onReport, onDismiss }) => {
  const [open, setOpen] = useState(false);
  if (!canDelete && !canReport && !canDismiss) return null;
  const item = 'block w-full text-left px-3 py-2 text-sm hover:bg-surface-muted';
  const run = (fn: () => void) => () => { setOpen(false); fn(); };
  return (
    <div className="relative">
      <button aria-label="More actions" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="p-1 rounded-ctl text-ink-subtle hover:text-ink hover:bg-surface-muted">
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} aria-hidden />
          <div role="menu" className="absolute right-0 z-20 mt-1 w-40 overflow-hidden rounded-ctl border-ui border-line bg-surface shadow-pop">
            {canDismiss && <button role="menuitem" className={item} onClick={run(onDismiss)}>Keep, clear reports</button>}
            {canReport && <button role="menuitem" className={item} onClick={run(onReport)}>Report</button>}
            {canDelete && <button role="menuitem" className={classNames(item, 'text-danger')} onClick={run(onDelete)}>Delete</button>}
          </div>
        </>
      )}
    </div>
  );
};

const Discussion: React.FC = () => {
  const { user } = useAuth();
  const { activeCourseId, syllabusTopics } = useData();
  const [posts, setPosts] = useState<DiscussionPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [topicId, setTopicId] = useState('');
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [reported, setReported] = useState<Set<string>>(new Set());

  const me = user?.id;
  const moderator = user?.role === 'teacher' || user?.role === 'admin';

  const load = useCallback(async () => {
    if (!activeCourseId) return;
    try {
      setPosts(await api.discussion(activeCourseId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the discussion.');
    }
  }, [activeCourseId]);

  // The page is keyed by subject, so it loads once per subject; "new" markers are cleared by the parent when it is left.
  useEffect(() => {
    if (!activeCourseId) return;
    let live = true;
    api.discussion(activeCourseId)
      .then((list) => { if (live) setPosts(list); })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : 'Could not load the discussion.'); });
    return () => { live = false; };
  }, [activeCourseId]);

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Please try again.');
    }
  };

  const submitPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !activeCourseId) return;
    const content = text;
    const topic = topicId;
    setText('');
    setTopicId('');
    act(() => api.createPost(activeCourseId, content, topic));
  };

  const submitReply = (postId: string) => {
    const content = replyText[postId]?.trim();
    if (!content) return;
    setReplyText((prev) => ({ ...prev, [postId]: '' }));
    act(() => api.createPostReply(postId, content));
  };

  const topicsWithPosts = useMemo(() => {
    const ids = new Set((posts ?? []).map((p) => p.topicId).filter(Boolean));
    return syllabusTopics.filter((t) => ids.has(t.id));
  }, [posts, syllabusTopics]);

  const visible = (posts ?? []).filter((p) => !filter || p.topicId === filter);

  const confirmReport = (type: 'question' | 'reply', id: string) => {
    setReported((prev) => new Set(prev).add(id));
    act(() => api.reportPost(type, id));
  };

  const replyRow = (post: DiscussionPost, reply: DiscussionReply) => {
    const best = post.acceptedReplyId === reply.id;
    const canPick = post.userId === me || moderator;
    return (
      <li key={reply.id} className={classNames(best && 'rounded-ctl bg-success-soft px-3 py-2 -mx-3')}>
        <p className="text-sm text-ink-subtle">
          <span className="font-semibold text-ink">{reply.authorName}</span>
          {reply.authorRole === 'teacher' && <span className="ml-2">Teacher</span>}
          <span className="ml-2">{ago(reply.createdAt)}</span>
          {reply.isNew && <span className="ml-2 font-semibold text-brand-600">New</span>}
          {best && <span className="ml-2 font-semibold text-success">Best answer</span>}
          {reply.reports > 0 && <span className="ml-2 font-semibold text-danger">Reported</span>}
        </p>
        <p className="mt-0.5 whitespace-pre-wrap">{reply.content}</p>
        <div className="mt-1 flex items-center gap-1 text-ink-subtle">
          <button
            onClick={() => act(() => api.toggleHelpful('reply', reply.id))}
            aria-pressed={reply.iFoundHelpful}
            className={classNames('inline-flex items-center gap-1.5 rounded-ctl px-2 py-1 text-xs font-semibold hover:bg-surface-muted', reply.iFoundHelpful && 'text-brand-600')}
          >
            <ThumbsUp className="w-3.5 h-3.5" /> Helpful{reply.helpful > 0 && ` · ${reply.helpful}`}
          </button>
          {canPick && (
            <button
              onClick={() => act(() => api.setBestAnswer(post.id, best ? null : reply.id))}
              className="inline-flex items-center gap-1.5 rounded-ctl px-2 py-1 text-xs font-semibold hover:bg-surface-muted"
            >
              <Check className="w-3.5 h-3.5" /> {best ? 'Unmark best answer' : 'Best answer'}
            </button>
          )}
          <Actions
            canDelete={reply.userId === me || moderator}
            canReport={reply.userId !== me && !moderator && !reported.has(reply.id)}
            canDismiss={moderator && reply.reports > 0}
            onDelete={() => act(() => api.deletePostReply(reply.id))}
            onReport={() => confirmReport('reply', reply.id)}
            onDismiss={() => act(() => api.dismissReports('reply', reply.id))}
          />
        </div>
      </li>
    );
  };

  if (!activeCourseId) return null;
  if (!posts && !error) return <Spinner label="Loading…" />;

  return (
    <div>
      <form onSubmit={submitPost} className="mb-section">
        <div className="flex gap-3">
          <Input className="h-12" placeholder="Ask or share something with your class…" aria-label="New post" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" className="h-12 px-5" icon={<Send className="w-4 h-4" />} disabled={!text.trim()}>Post</Button>
        </div>
        {text.trim() && syllabusTopics.length > 0 && (
          <Select className="mt-3 w-auto max-w-full" aria-label="Topic" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
            <option value="">No topic</option>
            {syllabusTopics.map((t) => <option key={t.id} value={t.id}>{t.topicName}</option>)}
          </Select>
        )}
      </form>

      {error && <div className="mb-group"><Alert tone="error">{error}</Alert></div>}

      {topicsWithPosts.length > 0 && (
        <Select className="mb-group w-auto max-w-full" aria-label="Filter by topic" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All topics</option>
          {topicsWithPosts.map((t) => <option key={t.id} value={t.id}>{t.topicName}</option>)}
        </Select>
      )}

      {visible.length === 0 ? (
        <p className="text-ink-muted">{filter ? 'Nothing on this topic yet.' : 'Nothing here yet. Start the conversation.'}</p>
      ) : (
        <div className="space-y-section">
          {visible.map((post) => {
            const expanded = open === post.id;
            const count = post.replies.length;
            const newReplies = post.replies.filter((r) => r.isNew).length;
            const best = post.replies.find((r) => r.id === post.acceptedReplyId);
            return (
              <article key={post.id}>
                <div className="flex gap-4">
                  <Avatar name={post.authorName} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm text-ink-subtle">
                        <span className="font-semibold text-ink">{post.authorName}</span>
                        {post.authorRole === 'teacher' && <span className="ml-2">Teacher</span>}
                        <span className="ml-2">{ago(post.createdAt)}</span>
                        {post.isNew && <span className="ml-2 font-semibold text-brand-600">New</span>}
                        {post.reports > 0 && <span className="ml-2 font-semibold text-danger">Reported</span>}
                      </p>
                      <Actions
                        canDelete={post.userId === me || moderator}
                        canReport={post.userId !== me && !moderator && !reported.has(post.id)}
                        canDismiss={moderator && post.reports > 0}
                        onDelete={() => act(() => api.deletePost(post.id))}
                        onReport={() => confirmReport('question', post.id)}
                        onDismiss={() => act(() => api.dismissReports('question', post.id))}
                      />
                    </div>
                    <p className="mt-1 text-lg leading-relaxed whitespace-pre-wrap">{post.content}</p>
                    {post.topicName && <p className="mt-1 text-sm text-ink-subtle">{post.topicName}</p>}

                    <div className="mt-stack flex items-center gap-1 text-ink-subtle">
                      <button
                        onClick={() => act(() => api.toggleHelpful('question', post.id))}
                        aria-pressed={post.iFoundHelpful}
                        className={classNames('inline-flex items-center gap-1.5 rounded-ctl px-2 py-1 text-sm font-semibold hover:bg-surface-muted', post.iFoundHelpful && 'text-brand-600')}
                      >
                        <ThumbsUp className="w-4 h-4" /> {post.helpful > 0 ? post.helpful : 'Me too'}
                      </button>
                      <button
                        onClick={() => setOpen(expanded ? null : post.id)}
                        aria-expanded={expanded}
                        className="rounded-ctl px-2 py-1 text-sm font-semibold hover:bg-surface-muted"
                      >
                        {count === 0 ? 'Reply' : `${count} ${count === 1 ? 'reply' : 'replies'}`}
                        {!expanded && newReplies > 0 && <span className="ml-2 text-brand-600">{newReplies} new</span>}
                      </button>
                    </div>

                    {!expanded && best && (
                      <p className="mt-stack text-ink-muted border-l-ui border-success pl-4">
                        <span className="font-semibold text-success">Best answer</span> · {best.content.length > 140 ? `${best.content.slice(0, 140)}…` : best.content}
                      </p>
                    )}

                    {expanded && (
                      <div className="mt-group">
                        {count > 0 && <ul className="space-y-group border-l-ui border-line/40 pl-6">{post.replies.map((r) => replyRow(post, r))}</ul>}
                        <div className={classNames('flex gap-3', count > 0 && 'mt-group')}>
                          <Input
                            placeholder="Write a reply…"
                            aria-label={`Reply to ${post.authorName}`}
                            value={replyText[post.id] ?? ''}
                            onChange={(e) => setReplyText((prev) => ({ ...prev, [post.id]: e.target.value }))}
                            onKeyDown={(e) => e.key === 'Enter' && submitReply(post.id)}
                          />
                          <Button variant="ghost" aria-label="Send reply" onClick={() => submitReply(post.id)}><Send className="w-4 h-4" /></Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Discussion;
