import { useMemo } from 'react';
import { useAuth, useData } from '../../context';
import { LEVEL_LABEL, LEVEL_SCORE, scoreTone } from '../../utils/understanding';
import type { SyllabusTopic } from '../../types';

export interface TopicSignal {
  /** Short text shown on the path, e.g. "Lost" (student) or "avg 1.9" (teacher). */
  label: string;
  score: number;
  tone: 'danger' | 'warning' | 'success';
}

/** How the current person is doing on each topic: their own latest rating (student) or the class average (teacher). */
export function useTopicSignals(): (topic: SyllabusTopic) => TopicSignal | undefined {
  const { canManageCourses } = useAuth();
  const { understandingEntries, understandingAnalytics } = useData();

  return useMemo(() => {
    const byKey = new Map<string, TopicSignal>();
    if (canManageCourses) {
      understandingAnalytics?.topics.forEach((t) =>
        byKey.set(t.topic.toLowerCase(), { label: `avg ${t.averageScore.toFixed(1)}`, score: t.averageScore, tone: scoreTone(t.averageScore) }),
      );
    } else {
      [...understandingEntries]
        .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
        .forEach((e) => {
          const score = LEVEL_SCORE[e.level];
          const signal = { label: LEVEL_LABEL[e.level], score, tone: scoreTone(score) };
          byKey.set((e.topicId ?? e.topic).toLowerCase(), signal);
          byKey.set(e.topic.toLowerCase(), signal);
        });
    }
    return (topic) => byKey.get(topic.id.toLowerCase()) ?? byKey.get(topic.topicName.toLowerCase());
  }, [canManageCourses, understandingEntries, understandingAnalytics]);
}
