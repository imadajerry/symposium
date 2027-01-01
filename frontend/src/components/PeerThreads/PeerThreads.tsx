import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { useData } from '../../context';
import { Button, Input } from '../ui';

const PeerThreads: React.FC = () => {
  const { currentUser, peerThreads, addPeerThread, addPeerReply } = useData();
  const [title, setTitle] = useState('');
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    await addPeerThread(title);
    setTitle('');
  };

  const handleReply = async (threadId: string) => {
    if (!replyText[threadId]?.trim()) return;
    await addPeerReply(threadId, replyText[threadId]);
    setReplyText((prev) => ({ ...prev, [threadId]: '' }));
  };

  return (
    <div>
      {currentUser.role === 'student' && (
        <form onSubmit={handleCreate} className="flex gap-3 mb-section">
          <Input className="h-12" placeholder="Start a thread with your classmates…" aria-label="New thread" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Button type="submit" className="h-12 px-5" icon={<Send className="w-4 h-4" />}>Start</Button>
        </form>
      )}
      {peerThreads.length === 0 ? (
        <p className="text-ink-muted">No peer threads yet.</p>
      ) : (
        <div className="space-y-section">
          {peerThreads.map((thread) => (
            <article key={thread.id}>
              <h3 className="font-display text-xl font-semibold">{thread.title}</h3>
              <p className="text-sm text-ink-subtle">Started by {thread.ownerName}</p>
              {thread.messages.length > 0 && (
                <ul className="mt-group space-y-stack border-l-ui border-line/40 pl-6">
                  {thread.messages.slice(-3).map((message) => (
                    <li key={message.id} className="text-ink-muted">{message.content}</li>
                  ))}
                </ul>
              )}
              <div className="mt-group flex gap-3">
                <Input
                  placeholder="Write a reply…"
                  aria-label={`Reply to ${thread.title}`}
                  value={replyText[thread.id] ?? ''}
                  onChange={(e) => setReplyText((prev) => ({ ...prev, [thread.id]: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && handleReply(thread.id)}
                />
                <Button variant="ghost" aria-label="Send reply" onClick={() => handleReply(thread.id)}><Send className="w-4 h-4" /></Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default PeerThreads;
