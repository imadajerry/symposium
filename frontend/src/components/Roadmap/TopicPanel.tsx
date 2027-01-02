import React from 'react';
import classNames from 'classnames';
import { CheckCircle2, LineChart, X } from 'lucide-react';
import { useAuth, useData } from '../../context';
import type { RoadmapTopic } from '../../utils/roadmap';
import { Button } from '../ui';
import type { TopicSignal } from './useTopicSignals';

interface TopicPanelProps {
  item: RoadmapTopic;
  signal?: TopicSignal;
  /** True once the person picked a topic. Small screens only show the sheet then. */
  explicit: boolean;
  onClose: () => void;
  onAskAi: (topicName: string, topicId: string) => void;
  onOpenMaterials: () => void;
  onOpenInsights: (topicId?: string) => void;
}

const STATUS_LABEL = { done: 'Taught', next: 'Up next in class', todo: 'Not taught yet' } as const;

/** One topic, one sentence, one main action. A side panel on large screens, a bottom sheet on small ones. */
const TopicPanel: React.FC<TopicPanelProps> = ({ item, signal, explicit, onClose, onAskAi, onOpenMaterials, onOpenInsights }) => {
  const { canManageCourses } = useAuth();
  const { activeCourseId, coverTopic } = useData();
  const { topic, status } = item;

  const headline = signal
    ? canManageCourses
      ? `Class average ${signal.score.toFixed(1)} out of 5`
      : `You rated this "${signal.label}"`
    : canManageCourses
    ? 'No ratings yet'
    : status === 'todo'
    ? 'Nothing to rate until it is taught'
    : 'You have not rated this yet';

  const primary =
    canManageCourses && status !== 'done' && activeCourseId ? (
      <Button icon={<CheckCircle2 className="w-4 h-4" />} onClick={() => coverTopic(activeCourseId, topic.id)}>Mark as covered</Button>
    ) : !canManageCourses && status !== 'todo' ? (
      <Button icon={<LineChart className="w-4 h-4" />} onClick={() => onOpenInsights(topic.id)}>{signal ? 'Update my rating' : 'Rate this topic'}</Button>
    ) : null;

  const link = 'text-sm font-semibold text-ink-muted hover:text-ink underline underline-offset-4 decoration-line/50';

  return (
    <aside
      aria-label="Topic details"
      className={classNames(
        'bg-surface border-ui border-line shadow-card p-8 rounded-card',
        'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:rounded-b-none max-lg:max-h-[80vh] max-lg:overflow-y-auto max-lg:shadow-pop max-lg:p-6 max-lg:pb-8',
        explicit ? 'block' : 'hidden lg:block',
        'lg:sticky lg:top-28 lg:self-start',
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm text-ink-subtle">{STATUS_LABEL[status]}</p>
        <button onClick={onClose} aria-label="Close details" className="lg:hidden -mt-1 p-1 text-ink-muted"><X className="w-5 h-5" /></button>
      </div>
      <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight">{topic.topicName}</h2>
      <p className={classNames('mt-3', signal?.tone === 'danger' ? 'text-danger font-medium' : 'text-ink-muted')}>{headline}</p>

      <div className="mt-group flex flex-wrap items-center gap-x-6 gap-y-4">
        {primary}
        <button onClick={() => onAskAi(topic.topicName, topic.id)} className={link}>Ask the AI</button>
        <button onClick={onOpenMaterials} className={link}>Materials</button>
      </div>
    </aside>
  );
};

export default TopicPanel;
