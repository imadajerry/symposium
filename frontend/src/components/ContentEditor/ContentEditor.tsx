import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Field, Input, Modal, Textarea, Alert } from '../ui';

type Json = Record<string, unknown>;

interface ModuleDraft {
  raw: Json;
  title: string;
  summary: string;
  topics: string;
  objectives: string;
  keyTerms: string;
}

const text = (v: unknown): string => {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(text).join(', ');
  if (v && typeof v === 'object') return Object.values(v).map(text).join(': ');
  return '';
};
const lines = (v: unknown): string => (Array.isArray(v) ? v.map(text) : v ? [text(v)] : []).filter((s) => s.trim()).join('\n');
const list = (v: string): string[] => v.split('\n').map((s) => s.trim()).filter(Boolean);
const objectivesKey = (m: Json) => ('learningObjectives' in m || !('objectives' in m) ? 'learningObjectives' : 'objectives');

function toDraft(m: Json): ModuleDraft {
  return {
    raw: m,
    title: text(m.title),
    summary: text(m.summary),
    topics: lines(m.topics),
    objectives: lines(m[objectivesKey(m)]),
    keyTerms: lines(m.keyTerms),
  };
}

/** Writes the edited fields back over the original module, so fields the form doesn't show survive. */
function fromDraft(d: ModuleDraft): Json {
  return {
    ...d.raw,
    title: d.title.trim(),
    summary: d.summary.trim(),
    topics: list(d.topics),
    [objectivesKey(d.raw)]: list(d.objectives),
    keyTerms: list(d.keyTerms),
  };
}

interface Props {
  contentJson: string;
  /** True when students can already see this content, so a save goes live at once. */
  published: boolean;
  onSave: (contentJson: string) => Promise<void>;
  onClose: () => void;
}

const ContentEditor: React.FC<Props> = ({ contentJson, published, onSave, onClose }) => {
  const [original] = useState<Json>(() => {
    try {
      const parsed = JSON.parse(contentJson);
      return parsed && typeof parsed === 'object' ? (parsed as Json) : {};
    } catch {
      return {};
    }
  });
  const [courseTitle, setCourseTitle] = useState(text(original.courseTitle));
  const [overview, setOverview] = useState(text(original.overview));
  const [modules, setModules] = useState<ModuleDraft[]>(() =>
    (Array.isArray(original.modules) ? (original.modules as Json[]) : []).map(toDraft)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = (i: number, change: Partial<ModuleDraft>) =>
    setModules((prev) => prev.map((m, idx) => (idx === i ? { ...m, ...change } : m)));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const next: Json = {
        ...original,
        courseTitle: courseTitle.trim(),
        overview: overview.trim(),
        modules: modules.filter((m) => m.title.trim()).map(fromDraft),
      };
      await onSave(JSON.stringify(next));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your changes.');
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Edit generated content"
      size="xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} loading={saving}>Save changes</Button>
        </>
      }
    >
      <div className="space-y-section">
        {published && <p className="text-sm text-ink-muted">Students already see this content, so your changes go live as soon as you save.</p>}
        {error && <Alert tone="error">{error}</Alert>}

        <div className="space-y-group">
          <Field label="Course title">{(id) => <Input id={id} value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} />}</Field>
          <Field label="Overview">{(id) => <Textarea id={id} rows={3} value={overview} onChange={(e) => setOverview(e.target.value)} />}</Field>
        </div>

        {modules.map((m, i) => (
          <section key={i} className="space-y-group">
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <Field label={`Module ${i + 1}`}>{(id) => <Input id={id} value={m.title} onChange={(e) => patch(i, { title: e.target.value })} />}</Field>
              </div>
              <Button variant="ghost" size="sm" aria-label={`Remove module ${i + 1}`} onClick={() => setModules((prev) => prev.filter((_, idx) => idx !== i))}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
            <Field label="Summary">{(id) => <Textarea id={id} rows={3} value={m.summary} onChange={(e) => patch(i, { summary: e.target.value })} />}</Field>
            <Field label="Topics" hint="One per line">{(id) => <Textarea id={id} rows={5} value={m.topics} onChange={(e) => patch(i, { topics: e.target.value })} />}</Field>
            <Field label="Learning objectives" hint="One per line">{(id) => <Textarea id={id} rows={4} value={m.objectives} onChange={(e) => patch(i, { objectives: e.target.value })} />}</Field>
            <Field label="Key terms" hint="One per line">{(id) => <Textarea id={id} rows={3} value={m.keyTerms} onChange={(e) => patch(i, { keyTerms: e.target.value })} />}</Field>
          </section>
        ))}

        <Button variant="secondary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => setModules((prev) => [...prev, toDraft({ title: '', topics: [] })])}>
          Add module
        </Button>
      </div>
    </Modal>
  );
};

export default ContentEditor;
