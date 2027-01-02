import React, { useMemo, useState } from 'react';
import classNames from 'classnames';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useAuth, useData } from '../../context';
import { buildRoadmap } from '../../utils/roadmap';
import type { RoadmapTopic, RoadmapUnit } from '../../utils/roadmap';
import { EmptyState } from '../ui';
import { useTopicSignals } from './useTopicSignals';
import type { TopicSignal } from './useTopicSignals';
import TopicPanel from './TopicPanel';

const pad = (n: number) => String(n).padStart(2, '0');

const dotClass = (item: RoadmapTopic, signal?: TopicSignal) => {
  if (signal?.tone === 'danger') return 'bg-danger';
  if (item.status === 'done') return 'bg-success';
  if (item.status === 'next') return 'bg-accent';
  return 'bg-surface-muted';
};

/** Only say something on a row when it needs attention. The dot already shows the rest. */
const attentionLabel = (signal?: TopicSignal) => (signal?.tone === 'danger' ? signal.label : undefined);

interface RoadmapProps {
  onAskAi: (topicName: string, topicId: string) => void;
  onOpenMaterials: () => void;
  onOpenInsights: (topicId?: string) => void;
}

/** The subject home: the syllabus drawn as a path, grouped into foldable units, with the next step highlighted. */
const Roadmap: React.FC<RoadmapProps> = (props) => {
  const { canManageCourses } = useAuth();
  const { courses, activeCourseId, syllabusTopics } = useData();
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
  const isOpen = (u: RoadmapUnit) => !(folded[u.id] ?? !u.isCurrent);

  return (
    <div className="grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-section lg:gap-24">
      <section aria-label={`${course.title} roadmap`}>
        <h1 className="sr-only">{course.title}</h1>
        {all.length === 0 ? (
          <div className="border-ui border-dashed border-line rounded-card">
            <EmptyState
              title="No syllabus yet"
              description={canManageCourses ? 'Upload a syllabus under Materials and the roadmap appears here.' : 'Your teacher has not added a syllabus yet.'}
            />
          </div>
        ) : (
          <>
            <p className="text-ink-subtle mb-group">{covered} of {all.length} topics taught</p>
            <div className="space-y-section">
              {units.map((unit) => (
                <UnitBlock
                  key={unit.id}
                  unit={unit}
                  open={isOpen(unit)}
                  onToggle={() => setFolded((f) => ({ ...f, [unit.id]: isOpen(unit) }))}
                  selectedId={selectedId ?? undefined}
                  onSelect={(t) => setSelectedId(t.topic.id)}
                  signalFor={signalFor}
                />
              ))}
            </div>
          </>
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
    <button onClick={onToggle} aria-expanded={open} className="w-full flex items-center justify-between gap-4 text-left">
      <span className="font-display text-2xl font-semibold tracking-tight">
        <span className="text-brand-600 mr-3 text-lg font-medium">{pad(unit.number)}</span>
        {unit.title}
      </span>
      <span className="flex items-center gap-1 text-sm text-ink-subtle whitespace-nowrap">
        {!open && <>{unit.covered} of {unit.topics.length}</>}
        {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
      </span>
    </button>
    {open && (
      <ol className="mt-group pl-11">
        {unit.topics.map((item, index) => {
          const signal = signalFor(item.topic);
          const label = attentionLabel(signal);
          const isSelected = item.topic.id === selectedId;
          const isNext = item.status === 'next';
          return (
            <li key={item.topic.id} className="relative py-1">
              {/* Path segments meet at the dot, so the line starts at the first topic and stops at the last. */}
              {index > 0 && <span aria-hidden className="absolute -left-[30px] top-0 h-1/2 w-[2px] bg-line-strong/70" />}
              {index < unit.topics.length - 1 && <span aria-hidden className="absolute -left-[30px] top-1/2 bottom-0 w-[2px] bg-line-strong/70" />}
              <span
                aria-hidden
                className={classNames(
                  'absolute -left-[38px] top-1/2 -translate-y-1/2 z-10 w-[18px] h-[18px] rounded-full border-ui border-line',
                  dotClass(item, signal),
                  isNext && 'ring-4 ring-accent/30',
                )}
              />
              <button
                onClick={() => onSelect(item)}
                aria-current={isSelected ? 'true' : undefined}
                className={classNames(
                  'w-full text-left flex items-center justify-between gap-4 rounded-ctl px-4 py-4 transition',
                  isNext ? 'bg-surface border-ui border-line text-ink' : isSelected ? 'bg-surface-muted' : 'hover:bg-surface-muted/60',
                  item.status === 'todo' && !isSelected && 'text-ink-muted',
                )}
              >
                <span>
                  {isNext && <span className="block text-[11px] font-bold uppercase tracking-widest text-brand-600 mb-0.5">You are here</span>}
                  <span className={classNames('text-lg', isNext ? 'font-semibold' : 'font-medium')}>{item.topic.topicName}</span>
                </span>
                {label && <span className="text-sm font-semibold text-danger whitespace-nowrap">{label}</span>}
              </button>
            </li>
          );
        })}
      </ol>
    )}
  </div>
);

export default Roadmap;
