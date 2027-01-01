import React from 'react';
import classNames from 'classnames';
import { Bot, CheckCircle2, FileText, LineChart, X } from 'lucide-react';
import { useAuth, useData } from '../../context';
import type { RoadmapTopic } from '../../utils/roadmap';
import { Badge, Button } from '../ui';
import type { TopicSignal } from './useTopicSignals';

interface TopicPanelProps {
  item: RoadmapTopic;
  signal?: TopicSignal;
  /** True once the person picked a topic. Small screens only show the sheet then. */
  explicit: boolean;
  onClose: () => void;
  onAskAi: (topicName: string) => void;
  onOpenMaterials: () => void;
  onOpenInsights: () => void;
}

const STATUS_LABEL = { done: 'Taught', next: 'Up next in class', todo: 'Not taught yet' } as const;

/** Details for one topic. A side panel on large screens, a bottom sheet on small ones. */
const TopicPanel: React.FC<TopicPanelProps> = ({ item, signal, explicit, onClose, onAskAi, onOpenMaterials, onOpenInsights }) => {
  const { canManageCourses } = useAuth();
  const { activeCourseId, coverTopic } = useData();
  const { topic, status } = item;

  const headline = signal
    ? canManageCourses
      ? `Class average ${signal.score.toFixed(1)} out of 5.`
      : `You rated this "${signal.label}".`
    : canManageCourses
    ? 'No student ratings for this topic yet.'
    : status === 'todo'
    ? 'Not taught yet, so there is nothing to rate.'
    : 'You have not rated this topic yet.';

  return (
    <aside
      aria-label="Topic details"
      className={classNames(
        'bg-surface border-ui border-line shadow-card p-6 rounded-card',
        'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:rounded-b-none max-lg:max-h-[80vh] max-lg:overflow-y-auto max-lg:shadow-pop',
        explicit ? 'block' : 'hidden lg:block',
        'lg:sticky lg:top-24 lg:self-start',
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <Badge tone={status === 'done' ? 'success' : status === 'next' ? 'warning' : 'neutral'}>{STATUS_LABEL[status]}</Badge>
        <button onClick={onClose} aria-label="Close details" className="lg:hidden p-1 text-ink-muted"><X className="w-5 h-5" /></button>
      </div>
      <p className="mt-4 text-xs text-ink-subtle font-medium">Topic {String(item.number).padStart(2, '0')}</p>
      <h2 className="font-display text-2xl font-semibold tracking-tight">{topic.topicName}</h2>
      <p className={classNames('mt-2', signal?.tone === 'danger' ? 'text-danger font-medium' : 'text-ink-muted')}>{headline}</p>

      <div className="mt-6 flex flex-wrap gap-2">
        {canManageCourses && status !== 'done' && activeCourseId && (
          <Button icon={<CheckCircle2 className="w-4 h-4" />} onClick={() => coverTopic(activeCourseId, topic.id)}>Mark as covered</Button>
        )}
        {!canManageCourses && (
          <Button icon={<LineChart className="w-4 h-4" />} onClick={onOpenInsights}>{signal ? 'Update my rating' : 'Rate this topic'}</Button>
        )}
        <Button variant="secondary" icon={<Bot className="w-4 h-4" />} onClick={() => onAskAi(topic.topicName)}>Ask the AI</Button>
        <Button variant="ghost" icon={<FileText className="w-4 h-4" />} onClick={onOpenMaterials}>Materials</Button>
      </div>
    </aside>
  );
};

export default TopicPanel;
