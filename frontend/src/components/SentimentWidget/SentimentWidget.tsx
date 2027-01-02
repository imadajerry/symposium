import React, { useEffect, useState } from 'react';
import classNames from 'classnames';
import { CheckCircle2, Download, Sparkles } from 'lucide-react';
import PracticeQuizModal from '../PracticeQuiz';
import FlashcardsModal from '../Flashcards';
import { useData } from '../../context';
import type { QuestionCluster, TeachingInsights, UnderstandingLevel } from '../../types';
import { api } from '../../utils/api';
import { Button, Select, Input } from '../ui';

const LEVELS: Array<{ value: UnderstandingLevel; label: string }> = [
  { value: 'lost', label: 'Lost' },
  { value: 'basic', label: 'Basic' },
  { value: 'okay', label: 'Okay' },
  { value: 'confident', label: 'Confident' },
  { value: 'mastered', label: 'Mastered' },
];

interface SentimentWidgetProps {
  /** Preselect a syllabus topic, e.g. when arriving from the roadmap. */
  initialTopicId?: string;
}

const SentimentWidget: React.FC<SentimentWidgetProps> = ({ initialTopicId }) => {
  const {
    currentUser,
    activeCourseId,
    submitUnderstanding,
    understandingAnalytics,
    syllabusTopics,       // improvement 1: use canonical topics from context
  } = useData();

  const [selectedTopicId, setSelectedTopicId] = useState(initialTopicId ?? '');
  const [customTopic, setCustomTopic] = useState('');
  const [isCustomChoice, setIsCustom] = useState(false);
  // With no syllabus topics yet, the free-text topic box is the only option.
  const isCustom = isCustomChoice || syllabusTopics.length === 0;
  const [tags, setTags] = useState('');
  const [showTags, setShowTags] = useState(false);
  const [lastSubmission, setLastSubmission] = useState<UnderstandingLevel | null>(null);
  const [insights, setInsights] = useState<TeachingInsights | null>(null);
  const [insightsFor, setInsightsFor] = useState<string | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [clusters, setClusters] = useState<QuestionCluster[] | null>(null);
  const [clustersLoading, setClustersLoading] = useState(false);
  const [clustersError, setClustersError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [cardsFor, setCardsFor] = useState<{ topic: string; topicId: string | null; review: boolean } | null>(null);
  const [dueCards, setDueCards] = useState(0);
  const [quizFor, setQuizFor] = useState<{ topic: string; topicId: string | null } | null>(null);

  useEffect(() => {
    if (!activeCourseId || currentUser?.role !== 'student') return;
    api.dueFlashcards(activeCourseId).then((r) => setDueCards(r.total)).catch(() => setDueCards(0));
  }, [activeCourseId, currentUser?.role]);

  const loadClusters = async () => {
    if (!activeCourseId) return;
    setClustersLoading(true);
    setClustersError(null);
    try {
      setClusters(await api.questionClusters(activeCourseId));
    } catch (err) {
      setClustersError(err instanceof Error ? err.message : 'Could not group questions.');
    } finally {
      setClustersLoading(false);
    }
  };

  const loadInsights = async () => {
    if (!activeCourseId) return;
    setInsightsLoading(true);
    setInsightsError(null);
    try {
      setInsights(await api.teachingInsights(activeCourseId));
      setInsightsFor(activeCourseId);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Could not generate insights.');
    } finally {
      setInsightsLoading(false);
    }
  };

  // Improvement 1: group topics by module for a richer select UX
  const groupedTopics = syllabusTopics.reduce<Record<string, typeof syllabusTopics>>((acc, t) => {
    const key = t.moduleTitle ?? 'General';
    (acc[key] ??= []).push(t);
    return acc;
  }, {});

  const handleSubmit = async (level: UnderstandingLevel) => {
    if (!activeCourseId) return;
    const canonical = syllabusTopics.find((t) => t.id === selectedTopicId);
    const topicName = isCustom ? customTopic.trim() : (canonical?.topicName ?? '');
    if (!topicName) return;

    await submitUnderstanding({
      topic: topicName,
      topicId: isCustom ? null : (canonical?.id ?? null),  // improvement 1: send topicId
      level,
      tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
    });
    setLastSubmission(level);
    setSelectedTopicId('');
    setCustomTopic('');
    setTags('');
    setIsCustom(false);
    setTimeout(() => setLastSubmission(null), 3000);
  };

  const download = async (kind: 'quiz-results' | 'understanding') => {
    if (!activeCourseId) return;
    setExporting(kind);
    setExportError(null);
    try {
      await api.downloadExport(activeCourseId, kind);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Could not download the file.');
    } finally {
      setExporting(null);
    }
  };

  const sectionTitle = 'text-sm font-semibold text-ink-subtle';

  // ---------- Teacher / Admin view ----------
  if (currentUser.role === 'teacher' || currentUser.role === 'admin') {
    const analytics = understandingAnalytics;
    const average = analytics?.averageScore?.toFixed(1);
    const participation = analytics?.participationRate != null ? `${Math.round(analytics.participationRate * 100)}%` : undefined;
    const byScore = [...(analytics?.topics ?? [])].sort((a, b) => a.averageScore - b.averageScore);
    const hasInsights = insights && insightsFor === activeCourseId;

    return (
      <div className="space-y-section">
        <section className="flex flex-wrap gap-x-section gap-y-group">
          <div>
            <p className={sectionTitle}>Class understanding</p>
            <p className="mt-1 font-display text-5xl font-semibold tracking-tight">{average ?? '–'}<span className="text-xl text-ink-subtle font-normal"> / 5</span></p>
          </div>
          <div>
            <p className={sectionTitle}>Responded</p>
            <p className="mt-1 font-display text-5xl font-semibold tracking-tight">{participation ?? '–'}</p>
          </div>
        </section>

        <section>
          <h2 className="font-display text-2xl font-semibold">Where the class struggles</h2>
          {byScore.length === 0 ? (
            <p className="mt-group text-ink-muted">No ratings yet. They appear as students rate topics.</p>
          ) : (
            <ul className="mt-group space-y-group">
              {byScore.map((t) => (
                <li key={t.topic}>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-lg">{t.topic}</span>
                    <span className={classNames('text-sm font-semibold', t.averageScore <= 2.5 ? 'text-danger' : 'text-ink-muted')}>{t.averageScore.toFixed(1)}</span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-surface-muted overflow-hidden">
                    <div className={classNames('h-full rounded-full', t.averageScore <= 2.5 ? 'bg-danger' : 'bg-ink')} style={{ width: `${(t.averageScore / 5) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-group">
          <h2 className="font-display text-2xl font-semibold">Ask the AI</h2>
          <div className="flex flex-wrap gap-3">
            <Button icon={<Sparkles className="w-4 h-4" />} loading={insightsLoading} disabled={!activeCourseId} onClick={loadInsights}>
              {hasInsights ? 'Refresh teaching tips' : 'Get teaching tips'}
            </Button>
            <Button variant="secondary" loading={clustersLoading} disabled={!activeCourseId} onClick={loadClusters}>Find repeated questions</Button>
          </div>
          {insightsError && <p className="text-danger text-sm">{insightsError}</p>}
          {clustersError && <p className="text-danger text-sm">{clustersError}</p>}
          {hasInsights && (
            <div className="space-y-group">
              {insights.summary && <p className="text-ink-muted">{insights.summary}</p>}
              {insights.recommendations.map((rec, i) => (
                <div key={i}>
                  <p className="font-semibold">{rec.topic}</p>
                  {rec.issue && <p className="text-ink-muted">{rec.issue}</p>}
                  {rec.action && <p>{rec.action}</p>}
                </div>
              ))}
            </div>
          )}
          {clusters && clusters.length === 0 && <p className="text-ink-muted">No repeated questions found.</p>}
          {clusters && clusters.map((c, i) => (
            <div key={i}>
              <p className="text-sm text-ink-subtle">Asked {c.size} times{c.unanswered > 0 ? `, ${c.unanswered} unanswered` : ''}</p>
              <p>{c.representative}</p>
            </div>
          ))}
        </section>

        <section className="space-y-group">
          <h2 className="font-display text-2xl font-semibold">Export</h2>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" icon={<Download className="w-4 h-4" />} loading={exporting === 'quiz-results'} disabled={!activeCourseId} onClick={() => download('quiz-results')}>Quiz results</Button>
            <Button variant="secondary" icon={<Download className="w-4 h-4" />} loading={exporting === 'understanding'} disabled={!activeCourseId} onClick={() => download('understanding')}>Class understanding</Button>
          </div>
          {exportError && <p className="text-danger text-sm">{exportError}</p>}
        </section>
      </div>
    );
  }

  // ---------- Student view ----------
  if (currentUser.role === 'student') {
    const hasTopics = syllabusTopics.length > 0;
    const currentTopicName = isCustom ? customTopic : (syllabusTopics.find((t) => t.id === selectedTopicId)?.topicName ?? '');
    const canSubmit = currentTopicName.trim().length > 0;
    const link = 'text-sm font-semibold text-ink-muted hover:text-ink underline underline-offset-4 decoration-line/50';

    return (
      <div className="max-w-xl space-y-group">
        <h2 className="font-display text-3xl font-semibold tracking-tight">How well do you get it?</h2>

        {hasTopics && !isCustom ? (
          <Select
            aria-label="Topic"
            className="h-12"
            value={selectedTopicId}
            onChange={(e) => {
              if (e.target.value === '__custom__') {
                setIsCustom(true);
                setSelectedTopicId('');
              } else {
                setSelectedTopicId(e.target.value);
              }
            }}
          >
            <option value="">Choose a topic</option>
            {Object.entries(groupedTopics).map(([module, topics]) => (
              <optgroup key={module} label={module}>
                {topics.map((t) => <option key={t.id} value={t.id}>{t.topicName}</option>)}
              </optgroup>
            ))}
            <option value="__custom__">Another topic…</option>
          </Select>
        ) : (
          <div className="space-y-stack">
            <Input aria-label="Topic" className="h-12" placeholder="Topic, e.g. Newton's laws" value={customTopic} onChange={(e) => setCustomTopic(e.target.value)} />
            {hasTopics && <button type="button" className={link} onClick={() => { setIsCustom(false); setCustomTopic(''); }}>Choose from the syllabus</button>}
          </div>
        )}

        <div className="flex flex-wrap gap-3" role="group" aria-label="Your understanding">
          {LEVELS.map((level) => (
            <button
              key={level.value}
              onClick={() => handleSubmit(level.value)}
              disabled={!canSubmit}
              aria-pressed={lastSubmission === level.value}
              className={classNames(
                'rounded-ctl border-ui px-5 py-3 font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed',
                lastSubmission === level.value ? 'bg-nav text-nav-ink border-line shadow-btn' : 'bg-surface border-line/60 hover:border-line',
              )}
            >{level.label}</button>
          ))}
        </div>

        {lastSubmission && (
          <p className="text-success flex items-center gap-2 font-medium"><CheckCircle2 className="w-4 h-4" /> Saved, thank you.</p>
        )}

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-stack">
          <Button
            disabled={!canSubmit || !activeCourseId}
            onClick={() => setQuizFor({ topic: currentTopicName.trim(), topicId: isCustom ? null : (selectedTopicId || null) })}
          >Practise with a quiz</Button>
          <button type="button" disabled={!activeCourseId} className={link} onClick={() => setQuizFor({ topic: '', topicId: null })}>Quiz me on my weakest topic</button>
          <button type="button" disabled={!activeCourseId} className={link} onClick={() => setCardsFor({ topic: currentTopicName.trim(), topicId: isCustom ? null : (selectedTopicId || null), review: false })}>
            Flashcards{dueCards > 0 ? ` · ${dueCards} due` : ''}
          </button>
          <button type="button" className={link} onClick={() => setShowTags((v) => !v)}>{showTags ? 'Hide tags' : 'Add tags'}</button>
        </div>
        {showTags && <Input aria-label="Tags" placeholder="Tags, comma separated" value={tags} onChange={(e) => setTags(e.target.value)} />}

        {cardsFor && activeCourseId && (
          <FlashcardsModal subjectId={activeCourseId} topic={cardsFor.topic} topicId={cardsFor.topicId} startReview={cardsFor.review}
            onDueChange={setDueCards} onClose={() => setCardsFor(null)} />
        )}
        {quizFor && activeCourseId && (
          <PracticeQuizModal subjectId={activeCourseId} topic={quizFor.topic} topicId={quizFor.topicId} onClose={() => setQuizFor(null)} />
        )}
      </div>
    );
  }

  return null;
};

export default SentimentWidget;
