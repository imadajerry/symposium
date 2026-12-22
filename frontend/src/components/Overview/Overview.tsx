import React, { useMemo } from 'react';
import { AlertTriangle, BookOpenCheck, CheckCircle2, Circle, ClipboardCheck, HelpCircle, TrendingUp, Users } from 'lucide-react';
import { useAuth, useData } from '../../context';
import type { UnderstandingLevel } from '../../types';
import { Badge, Button, Card, CardHeader, ProgressBar, Stat } from '../ui';

export type OverviewTarget = 'learning' | 'discussions' | 'insights';

const LEVEL_SCORE: Record<UnderstandingLevel, number> = { lost: 1, basic: 2, okay: 3, confident: 4, mastered: 5 };
const LEVEL_LABEL: Record<UnderstandingLevel, string> = { lost: 'Lost', basic: 'Basic', okay: 'Okay', confident: 'Confident', mastered: 'Mastered' };

const scoreTone = (score: number) => (score < 2.5 ? 'danger' : score < 3.5 ? 'warning' : 'success');

/** First thing a user sees for a subject: what to do next, progress and trouble spots. Only real app data. */
const Overview: React.FC<{ onNavigate: (t: OverviewTarget) => void }> = ({ onNavigate }) => {
  const { canManageCourses } = useAuth();
  const { currentUser, courses, activeCourseId, syllabusTopics, questions, generatedContent, syllabi, understandingAnalytics, understandingEntries, coverTopic } = useData();
  const course = courses.find((c) => c.id === activeCourseId);

  const topics = useMemo(() => [...syllabusTopics].sort((a, b) => a.sortOrder - b.sortOrder), [syllabusTopics]);
  const covered = topics.filter((t) => t.coveredOn).length;
  const coveragePct = topics.length ? (covered / topics.length) * 100 : 0;
  const nextTopic = topics.find((t) => !t.coveredOn);
  const openQuestions = questions.filter((q) => !q.isAnswered);
  const myOpenQuestions = openQuestions.filter((q) => q.userId === currentUser?.id);
  const pendingReview = generatedContent.filter((g) => g.status === 'ready_for_review');
  const failedSyllabi = syllabi.filter((s) => s.status === 'failed');

  // Student: latest rating per topic, weakest first.
  const myTopics = useMemo(() => {
    const latest = new Map<string, (typeof understandingEntries)[number]>();
    [...understandingEntries]
      .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
      .forEach((e) => latest.set(e.topic, e));
    return [...latest.values()].sort((a, b) => LEVEL_SCORE[a.level] - LEVEL_SCORE[b.level]);
  }, [understandingEntries]);

  if (!course) return null;

  const weakTopics = understandingAnalytics ? [...understandingAnalytics.topics].sort((a, b) => a.averageScore - b.averageScore).slice(0, 5) : [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-ink-subtle">Subject overview</p>
        <h1 className="text-3xl font-bold tracking-tight mt-1">{course.title}</h1>
        <p className="text-ink-muted mt-1 max-w-2xl">{course.description}</p>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat emphasis label="Syllabus covered" value={`${Math.round(coveragePct)}%`} progress={coveragePct} hint={`${covered} of ${topics.length} topics taught`} icon={<BookOpenCheck className="w-5 h-5" />} />
        {canManageCourses ? (
          <>
            <Stat label="Class understanding" value={understandingAnalytics ? `${understandingAnalytics.averageScore.toFixed(1)}/5` : '–'} hint={understandingAnalytics ? `${Math.round(understandingAnalytics.participationRate * 100)}% of students responded` : 'No responses yet'} icon={<TrendingUp className="w-5 h-5" />} />
            <Stat label="Unanswered questions" value={openQuestions.length} hint={`${questions.length} asked in total`} icon={<HelpCircle className="w-5 h-5" />} />
            <Stat label="Awaiting your review" value={pendingReview.length} hint="AI-generated content to approve" icon={<ClipboardCheck className="w-5 h-5" />} />
          </>
        ) : (
          <>
            <Stat label="Topics I've rated" value={myTopics.length} hint={`of ${topics.length} on the syllabus`} icon={<TrendingUp className="w-5 h-5" />} />
            <Stat label="My open questions" value={myOpenQuestions.length} hint="Waiting for an answer" icon={<HelpCircle className="w-5 h-5" />} />
            <Stat label="Still to learn" value={topics.length - covered} hint="Topics not yet taught" icon={<Users className="w-5 h-5" />} />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 flex flex-col gap-6">
          {/* What to do next */}
          <Card padded={false}>
            <CardHeader title={canManageCourses ? 'Needs your attention' : 'Focus next'} icon={<AlertTriangle className="w-4 h-4" />} />
            <ul className="divide-y divide-line">
              {canManageCourses ? (
                <>
                  {failedSyllabi.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <span><strong>{s.fileName}</strong> failed to generate</span>
                      <Button size="sm" variant="secondary" onClick={() => onNavigate('learning')}>Retry</Button>
                    </li>
                  ))}
                  {pendingReview.length > 0 && (
                    <li className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <span>{pendingReview.length} generated content item(s) ready for review</span>
                      <Button size="sm" onClick={() => onNavigate('learning')}>Review</Button>
                    </li>
                  )}
                  {openQuestions.slice(0, 3).map((q) => (
                    <li key={q.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <span className="truncate"><strong>{q.authorName}</strong>: {q.content}</span>
                      <Button size="sm" variant="secondary" onClick={() => onNavigate('discussions')}>Answer</Button>
                    </li>
                  ))}
                  {failedSyllabi.length + pendingReview.length + openQuestions.length === 0 && (
                    <li className="px-5 py-6 text-sm text-ink-muted">Nothing needs attention. 🎉</li>
                  )}
                </>
              ) : (
                <>
                  {myTopics.filter((t) => LEVEL_SCORE[t.level] <= 3).slice(0, 4).map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <span><strong>{t.topic}</strong> <Badge tone={LEVEL_SCORE[t.level] <= 2 ? 'danger' : 'warning'} className="ml-2">{LEVEL_LABEL[t.level]}</Badge></span>
                      <Button size="sm" variant="secondary" onClick={() => onNavigate('insights')}>Practice</Button>
                    </li>
                  ))}
                  {myTopics.filter((t) => LEVEL_SCORE[t.level] <= 3).length === 0 && (
                    <li className="px-5 py-6 text-sm text-ink-muted">Rate how well you understand a topic in Insights and your weak spots will show up here.</li>
                  )}
                </>
              )}
            </ul>
          </Card>

          {/* Up next in the syllabus */}
          <Card padded={false}>
            <CardHeader title="Up next in the syllabus" icon={<BookOpenCheck className="w-4 h-4" />} />
            <div className="p-5">
              {nextTopic ? (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    {nextTopic.moduleTitle && <p className="text-xs uppercase tracking-wider text-ink-subtle">{nextTopic.moduleTitle}</p>}
                    <p className="text-lg font-semibold">{nextTopic.topicName}</p>
                  </div>
                  {canManageCourses && (
                    <Button icon={<CheckCircle2 className="w-4 h-4" />} onClick={() => coverTopic(course.id, nextTopic.id)}>Mark as covered</Button>
                  )}
                </div>
              ) : (
                <p className="text-sm text-ink-muted">{topics.length ? 'Every topic has been covered.' : 'No syllabus topics yet. Upload a syllabus and approve the generated content.'}</p>
              )}
            </div>
          </Card>
        </div>

        {/* Side column */}
        <div className="flex flex-col gap-6">
          {canManageCourses ? (
            <Card padded={false}>
              <CardHeader title="Weakest topics" icon={<TrendingUp className="w-4 h-4" />} />
              <ul className="p-5 space-y-4">
                {weakTopics.length === 0 && <li className="text-sm text-ink-muted">No understanding responses yet.</li>}
                {weakTopics.map((t) => (
                  <li key={t.topic}>
                    <div className="flex justify-between text-sm mb-1.5"><span className="font-medium truncate pr-2">{t.topic}</span><span className="text-ink-muted">{t.averageScore.toFixed(1)}/5</span></div>
                    <ProgressBar value={(t.averageScore / 5) * 100} tone={scoreTone(t.averageScore)} />
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          <Card padded={false}>
            <CardHeader title="Course progress" icon={<CheckCircle2 className="w-4 h-4" />} />
            <ul className="p-3 max-h-80 overflow-y-auto">
              {topics.length === 0 && <li className="p-2 text-sm text-ink-muted">No topics yet.</li>}
              {topics.map((t) => (
                <li key={t.id} className="flex items-start gap-2.5 px-2 py-1.5 text-sm">
                  {t.coveredOn ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-success shrink-0" /> : <Circle className="w-4 h-4 mt-0.5 text-ink-subtle shrink-0" />}
                  <span className={t.coveredOn ? 'text-ink-muted' : 'text-ink'}>{t.topicName}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Overview;
