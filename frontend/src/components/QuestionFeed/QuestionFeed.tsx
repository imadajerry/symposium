import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { useData } from '../../context';
import { Avatar, Button, Input } from '../ui';

const QuestionFeed: React.FC = () => {
  const { questions, activeCourseId, currentUser, addQuestion, addReply } = useData();
  const [newQText, setNewQText] = useState('');
  const [replyText, setReplyText] = useState<{ [key: string]: string }>({});

  const list = questions.filter((q) => (q.courseId ?? q.subjectId) === activeCourseId);
  const isStudent = currentUser.role === 'student';

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQText.trim() || !activeCourseId) return;
    await addQuestion(activeCourseId, newQText);
    setNewQText('');
  };

  const handleReply = async (qid: string) => {
    if (!replyText[qid]?.trim()) return;
    await addReply(qid, replyText[qid]);
    setReplyText((prev) => ({ ...prev, [qid]: '' }));
  };

  return (
    <div>
      {isStudent && (
        <form onSubmit={handleAsk} className="flex gap-3 mb-section">
          <Input placeholder="Ask your question…" aria-label="Your question" className="h-12" value={newQText} onChange={(e) => setNewQText(e.target.value)} />
          <Button type="submit" className="h-12 px-5" icon={<Send className="w-4 h-4" />}>Ask</Button>
        </form>
      )}

      {list.length === 0 ? (
        <p className="text-ink-muted">{isStudent ? 'No questions yet. Be the first to ask.' : 'Questions from students will show up here.'}</p>
      ) : (
        <div className="space-y-section">
          {list.map((q) => (
            <article key={q.id}>
              <div className="flex gap-4">
                <Avatar name={q.authorName} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-ink-subtle">
                    <span className="font-semibold text-ink">{q.authorName}</span>
                    {!q.isAnswered && <span className="ml-3 font-semibold text-danger">Waiting for an answer</span>}
                  </p>
                  <p className="mt-1 text-lg leading-relaxed">{q.content}</p>

                  {q.replies.length > 0 && (
                    <ul className="mt-group space-y-group border-l-ui border-line/40 pl-6">
                      {q.replies.map((r) => (
                        <li key={r.id}>
                          <p className="text-sm text-ink-subtle">
                            <span className="font-semibold text-ink">{r.authorName}</span>
                            {(r.authorRole ?? r.role) === 'teacher' && <span className="ml-2">Teacher</span>}
                          </p>
                          <p className="mt-0.5 text-ink-muted">{r.content}</p>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-group flex gap-3">
                    <Input
                      placeholder="Write a reply…"
                      aria-label={`Reply to ${q.authorName}`}
                      value={replyText[q.id] || ''}
                      onChange={(e) => setReplyText((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      onKeyDown={(e) => e.key === 'Enter' && handleReply(q.id)}
                    />
                    <Button variant="ghost" aria-label="Send reply" onClick={() => handleReply(q.id)}><Send className="w-4 h-4" /></Button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default QuestionFeed;
