import React, { useMemo, useState } from 'react';
import classNames from 'classnames';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useAuth, useData } from '../../context';
import { buildRoadmap } from '../../utils/roadmap';
import type { RoadmapTopic, RoadmapUnit, TopicStatus } from '../../utils/roadmap';
import { EmptyState, ProgressBar } from '../ui';
import { useTopicSignals } from './useTopicSignals';
import type { TopicSignal } from './useTopicSignals';
import TopicPanel from './TopicPanel';

const pad = (n: number) => String(n).padStart(2, '0');

const dotClass = (status: TopicStatus, signal?: TopicSignal) => {
  if (signal?.tone === 'danger') return 'bg-danger';
  if (status === 'done') return 'bg-success';
  if (status === 'next') return 'bg-accent';
  return 'bg-surface-muted';
};

interface RoadmapProps {
  onAskAi: (topicName: string) => void;
  onOpenMaterials: () => void;
  onOpenInsights: () => void;
}

/** The subject home: the syllabus drawn as a path, grouped into foldable units, with the next step highlighted. */
const Roadmap: React.FC<RoadmapProps> = (props) => {
  const { canManageCourses, user } = useAuth();
  const { courses, activeCourseId, syllabusTopics, questions } = useData();
  const signalFor = useTopicSignals();
  const course = courses.find((c) => c.id === activeCourseId);
  const units = useMemo(() => buildRoadmap(syllabusTopics), [syllabusTopics]);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!course) return null;

  const all = units.flatMap((u) => u.topics);
  const covered = all.filter((t) => t.status === 'done').length;
  const next = all.find((t) => t.status === 'next');
  const selected = all.find((t) => t.topic.id === selectedId) ?? next ?? all[0];
  const openQuestions = questions.filter((q) => !q.isAnswered).length;
  const isOpen = (u: RoadmapUnit) => !(folded[u.id] ?? !u.isCurrent);

  const summary = canManageCourses
    ? `${covered} of ${all.length} topics taught${openQuestions ? ` · ${openQuestions} unanswered question${openQuestions === 1 ? '' : 's'}` : ''}`
    : `${covered} of ${all.length} topics taught${next ? ` · next in class: ${next.topic.topicName}` : ''}`;

  return (
    <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-10">
      <section aria-label="Roadmap">
        <p className="text-sm text-ink-subtle">{canManageCourses ? 'Your course' : `Hi ${user?.name.split(' ')[0] ?? ''}`}</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">{course.title}</h1>
        <p className="mt-1 text-ink-muted">{summary}</p>
        {all.length > 0 && <ProgressBar className="mt-4 max-w-sm" value={(covered / all.length) * 100} tone="ink" />}

        {all.length === 0 ? (
          <div className="mt-8 border-ui border-dashed border-line rounded-card">
            <EmptyState
              title="No syllabus yet"
              description={canManageCourses ? 'Upload a syllabus under Materials and the roadmap appears here.' : 'Your teacher has not added a syllabus yet.'}
            />
          </div>
        ) : (
          <div className="mt-8 space-y-3">
            {units.map((unit) => (
              <UnitBlock
                key={unit.id}
                unit={unit}
                open={isOpen(unit)}
                onToggle={() => setFolded((f) => ({ ...f, [unit.id]: isOpen(unit) }))}
                selectedId={selected?.topic.id}
                onSelect={(t) => setSelectedId(t.topic.id)}
                signalFor={signalFor}
              />
            ))}
          </div>
        )}
      </section>

      {selected && (
        <TopicPanel
          key={selected.topic.id}
          item={selected}
          signal={signalFor(selected.topic)}
          explicit={selectedId !== null}
          onClose={() => setSelectedId(null)}
          {...props}
        />
      )}
    </div>
  );
};

const UnitBlock: React.FC<{
  unit: RoadmapUnit;
  open: boolean;
  onToggle: () => void;
  selectedId?: string;
  onSelect: (t: RoadmapTopic) => void;
  signalFor: (t: RoadmapTopic['topic']) => TopicSignal | undefined;
}> = ({ unit, open, onToggle, selectedId, onSelect, signalFor }) => (
  <div>
    <button
      onClick={onToggle}
      aria-expanded={open}
      className="w-full flex items-baseline justify-between gap-3 py-2 text-left"
    >
      <span className="font-display text-xl font-semibold">
        <span className="text-brand-600 mr-2 text-base font-medium">{pad(unit.number)}</span>
        {unit.title}
      </span>
      <span className="flex items-center gap-1 text-sm text-ink-subtle whitespace-nowrap">
        {unit.covered} of {unit.topics.length} taught
        {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
      </span>
    </button>
    {open && (
      <ol className="relative pl-10 mt-1">
        {unit.topics.map((item, index) => {
          const signal = signalFor(item.topic);
          const isSelected = item.topic.id === selectedId;
          return (
            <li key={item.topic.id} className="relative mb-3 last:mb-0">
              {/* Path segments meet at the dot, so the line starts at the first topic and stops at the last. */}
              {index > 0 && <span aria-hidden className="absolute -left-[28.5px] top-0 h-1/2 w-[3px] bg-line" />}
              {index < unit.topics.length - 1 && <span aria-hidden className="absolute -left-[28.5px] top-1/2 -bottom-3 w-[3px] bg-line" />}
              <span
                aria-hidden
                className={classNames(
                  'absolute -left-[37px] top-1/2 -translate-y-1/2 z-10 w-5 h-5 rounded-full border-ui border-line',
                  dotClass(item.status, signal),
                  item.status === 'next' && 'ring-4 ring-accent/30',
                )}
              />
              <button
                onClick={() => onSelect(item)}
                aria-current={isSelected ? 'true' : undefined}
                className={classNames(
                  'w-full text-left rounded-ctl border-ui px-4 py-3 transition',
                  isSelected ? 'bg-nav text-nav-ink border-line shadow-btn' : item.status === 'next' ? 'bg-surface border-line' : 'bg-surface border-line/60 hover:border-line',
                  item.status === 'todo' && !isSelected && 'text-ink-muted',
                )}
              >
                {item.status === 'next' && <span className="block text-[11px] font-bold uppercase tracking-widest text-brand-600">You are here</span>}
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">
                    <span className="text-xs font-medium opacity-60 mr-2">{pad(item.number)}</span>
                    {item.topic.topicName}
                  </span>
                  <span className={classNames('text-xs whitespace-nowrap', signal?.tone === 'danger' ? 'font-semibold text-danger' : 'opacity-70')}>
                    {signal?.label ?? (item.status === 'done' ? 'Taught' : item.status === 'next' ? 'Up next' : 'Not yet')}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    )}
  </div>
);

export default Roadmap;
