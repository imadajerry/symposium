import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context';
import { api } from '../../utils/api';
import type { Material, MaterialKind } from '../../types';
import { Alert, Badge, Button, EmptyState, Input, Select, Spinner, Tabs } from '../ui';
import type { TabItem } from '../ui';
import ShareFileModal from './ShareFileModal';
import { KIND_LABELS } from './kinds';

type Filter = 'all' | MaterialKind;

const TABS: TabItem<Filter>[] = [
  { id: 'all', label: 'All' },
  { id: 'notes', label: KIND_LABELS.notes.many },
  { id: 'study_material', label: KIND_LABELS.study_material.many },
  { id: 'past_paper', label: KIND_LABELS.past_paper.many },
];

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);
const day = (value: Date | string) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** The subject's shared files: notes, study materials and past papers, with one search across all of them. */
const Library: React.FC<{ subjectId: string }> = ({ subjectId }) => {
  const { user, canManageCourses } = useAuth();
  const [items, setItems] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [year, setYear] = useState('');
  const [topic, setTopic] = useState('');
  const [sharing, setSharing] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);

  const search = query.trim();

  const load = useCallback(async () => {
    try {
      setItems(search ? await api.searchMaterials(subjectId, search) : await api.materials(subjectId));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the library.');
    } finally {
      setLoading(false);
    }
  }, [subjectId, search]);

  // Search as you type, once typing pauses.
  useEffect(() => {
    const timer = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  useEffect(() => { setYear(''); setTopic(''); }, [filter, subjectId]);

  const topics = useMemo(() => [...new Set(items.map((m) => m.topic).filter((t): t is string => !!t))].sort(), [items]);
  const years = useMemo(() => [...new Set(items.filter((m) => m.kind === 'past_paper' && m.year).map((m) => m.year as number))].sort((a, b) => b - a), [items]);

  const shown = useMemo(() => {
    const rows = items.filter((m) => (filter === 'all' || m.kind === filter) && (!year || String(m.year) === year) && (!topic || m.topic === topic));
    return filter === 'past_paper' && !search ? [...rows].sort((a, b) => (b.year ?? 0) - (a.year ?? 0)) : rows;
  }, [items, filter, year, topic, search]);

  const open = async (material: Material) => {
    try {
      await api.openMaterial(material);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the file.');
    }
  };

  const remove = async (material: Material) => {
    try {
      await api.deleteMaterial(material.id);
      setItems((current) => current.filter((m) => m.id !== material.id));
      setConfirming(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the file.');
    }
  };

  const showFilters = (filter === 'past_paper' && years.length > 1) || topics.length > 1;

  return (
    <section>
      <div className="flex items-center justify-between gap-6 flex-wrap">
        <h2 className="font-display text-2xl font-semibold">Library</h2>
        <Button size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => setSharing(true)}>Share a file</Button>
      </div>

      <div className="relative mt-group">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-subtle pointer-events-none" aria-hidden />
        <Input className="pl-10 h-12" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search everything in this subject" aria-label="Search the library" />
      </div>

      <div className="mt-group flex items-center justify-between gap-4 flex-wrap">
        <Tabs items={TABS} value={filter} onChange={setFilter} />
        {showFilters && (
          <div className="flex gap-3">
            {filter === 'past_paper' && years.length > 1 && (
              <Select className="w-32" aria-label="Filter by year" value={year} onChange={(e) => setYear(e.target.value)}>
                <option value="">Any year</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </Select>
            )}
            {topics.length > 1 && (
              <Select className="w-44" aria-label="Filter by topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
                <option value="">Any topic</option>
                {topics.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            )}
          </div>
        )}
      </div>

      {error && <div className="mt-group"><Alert tone="error">{error}</Alert></div>}

      {loading ? (
        <Spinner />
      ) : shown.length === 0 ? (
        <EmptyState
          title={search ? 'Nothing matches that search' : items.length ? 'Nothing here yet' : 'The library is empty'}
          description={search ? undefined : items.length ? undefined : 'Share notes, study materials or last year’s papers for everyone in this subject.'}
        />
      ) : (
        <ul className="mt-group divide-y divide-line/40">
          {shown.map((material) => {
            const mine = material.uploadedBy === user?.id;
            const canRemove = mine || canManageCourses;
            const meta = [KIND_LABELS[material.kind]?.one, material.year, material.topic].filter(Boolean).join(' · ');
            return (
              <li key={material.id} className="py-5 first:pt-0">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <button onClick={() => open(material)} className="text-lg text-left hover:underline underline-offset-4 break-words">{material.title}</button>
                    <p className="mt-1 text-sm text-ink-muted">{meta}</p>
                    {material.snippet && <p className="mt-2 text-sm text-ink-muted line-clamp-2">…{material.snippet}…</p>}
                    <p className="mt-1 text-xs text-ink-subtle">
                      {mine ? 'You' : material.uploaderName}
                      {material.uploaderRole !== 'student' && <Badge tone="brand" className="ml-2">Teacher</Badge>}
                      {' · '}{day(material.createdAt)} · {size(material.sizeBytes)}
                    </p>
                  </div>
                  {canRemove && (confirming === material.id ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button size="sm" variant="danger" onClick={() => remove(material)}>Remove</Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>Keep</Button>
                    </div>
                  ) : (
                    <Button size="sm" variant="ghost" aria-label={`Remove ${material.title}`} title="Remove" onClick={() => setConfirming(material.id)}><Trash2 className="w-4 h-4" /></Button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {sharing && <ShareFileModal subjectId={subjectId} onClose={() => setSharing(false)} onShared={(m) => setItems((current) => [m, ...current])} />}
    </section>
  );
};

export default Library;
