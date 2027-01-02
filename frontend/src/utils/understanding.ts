import type { UnderstandingLevel } from '../types';

export const LEVEL_SCORE: Record<UnderstandingLevel, number> = { lost: 1, basic: 2, okay: 3, confident: 4, mastered: 5 };
export const LEVEL_LABEL: Record<UnderstandingLevel, string> = { lost: 'Lost', basic: 'Basic', okay: 'Okay', confident: 'Confident', mastered: 'Mastered' };

/** Below 2.5 is trouble, below 3.5 is shaky, the rest is fine. */
export const scoreTone = (score: number): 'danger' | 'warning' | 'success' => (score < 2.5 ? 'danger' : score < 3.5 ? 'warning' : 'success');
