export type NavId = 'roadmap' | 'materials' | 'discuss' | 'insights';

/** The whole menu. Keep it short: four places inside a subject, plus the AI assistant. */
export const NAV: Array<{ id: NavId; label: string }> = [
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'materials', label: 'Materials' },
  { id: 'discuss', label: 'Discuss' },
  { id: 'insights', label: 'Insights' },
];
