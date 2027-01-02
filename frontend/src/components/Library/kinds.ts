import type { MaterialKind } from '../../types';

export const KIND_LABELS: Record<MaterialKind, { one: string; many: string }> = {
  notes: { one: 'Notes', many: 'Notes' },
  study_material: { one: 'Study material', many: 'Study materials' },
  past_paper: { one: 'Past paper', many: 'Past papers' },
};
