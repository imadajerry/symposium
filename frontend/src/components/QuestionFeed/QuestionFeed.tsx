import React, { useState } from 'react';
import { CheckCircle2, MessageCircle, Send } from 'lucide-react';
import { useData } from '../../context';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Input } from '../ui';

const QuestionFeed: React.FC = () => {
  const { questions, activeCourseId, currentUser, addQuestion, addReply } = useData();
  const [newQText, setNewQText] = useState('');
  const [replyText, setReplyText] = useState<{ [key: string]: string }>({});

  const filteredQuestions = questions.filter((q) => (q.courseId ?? q.subjectId) === activeCourseId);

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
    <Card padded={false} className="flex flex-col max-w-3xl">
      <CardHeader
        title="Q&A"
        icon={<MessageCircle className="w-4 h-4" />}
        action={<Badge tone="success">{filteredQuestions.filter((q) => !q.isAnswered).length} open</Badge>}
      />

      <div className="divide-y-2 divide-line">
        {filteredQuestions.length === 0 ? (
          <EmptyState icon={<MessageCircle className="w-5 h-5" />} title="No questions yet" description={currentUser.role === 'student' ? 'Be the first to ask.' : 'Questions from students will show up here.'} />
        ) : (
          filteredQuestions.map((q) => (
            <article key={q.id} className="px-5 py-4 flex gap-3">
              <Avatar name={q.authorName} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">{q.authorName}</span>
                  <span className="text-xs text-ink-subtle">{q.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  {q.isAnswered
                    ? <Badge tone="success" className="ml-auto"><CheckCircle2 className="w-3 h-3 mr-1" />Answered</Badge>
                    : <Badge tone="warning" className="ml-auto">Open</Badge>}
                </div>
                <p className="mt-1 text-[15px] leading-relaxed">{q.content}</p>

                {q.replies.length > 0 && (
                  <ul className="mt-3 space-y-3 pl-4 border-l-ui border-line">
                    {q.replies.map((r) => (
                      <li key={r.id} className="flex gap-2.5">
                        <Avatar name={r.authorName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold">
                            {r.authorName}
                            {(r.authorRole ?? r.role) === 'teacher' && <Badge tone="brand" className="ml-2">Teacher</Badge>}
                          </p>
                          <p className="text-sm text-ink-muted mt-0.5">{r.content}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-3 flex gap-2">
                  <Input
                    placeholder="Reply in thread…"
                    aria-label={`Reply to ${q.authorName}`}
                    className="h-9"
                    value={replyText[q.id] || ''}
                    onChange={(e) => setReplyText((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    onKeyDown={(e) => e.key === 'Enter' && handleReply(q.id)}
                  />
                  <Button size="md" variant="secondary" aria-label="Send reply" className="h-9 px-3" onClick={() => handleReply(q.id)}>
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      {currentUser.role === 'student' && (
        <form onSubmit={handleAsk} className="p-4 border-t-ui border-line flex gap-2 bg-surface-muted rounded-b-card">
          <Input placeholder="Ask your question…" aria-label="Your question" value={newQText} onChange={(e) => setNewQText(e.target.value)} />
          <Button type="submit" icon={<Send className="w-4 h-4" />}>Ask</Button>
        </form>
      )}
    </Card>
  );
};

export default QuestionFeed;
