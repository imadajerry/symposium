import type { SyllabusTopic } from '../types';

export type TopicStatus = 'done' | 'next' | 'todo';

export interface RoadmapTopic {
  topic: SyllabusTopic;
  status: TopicStatus;
  /** 1-based position across the whole syllabus, shown as "03". */
  number: number;
}

export interface RoadmapUnit {
  id: string;
  title: string;
  number: number;
  topics: RoadmapTopic[];
  covered: number;
  /** True for the unit that holds the next topic (or the last unit when everything is covered). */
  isCurrent: boolean;
}

const FALLBACK_UNIT = 'Topics';

/** Groups syllabus topics into units by module title. The first untaught topic is "next". Pure, so it is easy to test. */
export function buildRoadmap(topics: SyllabusTopic[]): RoadmapUnit[] {
  const sorted = [...topics].sort((a, b) => a.sortOrder - b.sortOrder);
  const nextId = sorted.find((t) => !t.coveredOn)?.id;
  const units: RoadmapUnit[] = [];
  sorted.forEach((topic, i) => {
    const title = topic.moduleTitle?.trim() || FALLBACK_UNIT;
    let unit = units[units.length - 1];
    if (!unit || unit.title !== title) {
      unit = { id: `${units.length}-${title}`, title, number: units.length + 1, topics: [], covered: 0, isCurrent: false };
      units.push(unit);
    }
    const status: TopicStatus = topic.coveredOn ? 'done' : topic.id === nextId ? 'next' : 'todo';
    if (status === 'done') unit.covered += 1;
    unit.topics.push({ topic, status, number: i + 1 });
  });
  const current = units.find((u) => u.topics.some((t) => t.status === 'next')) ?? units[units.length - 1];
  if (current) current.isCurrent = true;
  return units;
}
