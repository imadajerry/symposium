import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { api } from '../../utils/api';
import type { Material, MaterialKind } from '../../types';
import { Alert, Button, Field, Input, Modal, Select } from '../ui';
import { KIND_LABELS } from './kinds';

interface ShareFileModalProps {
  subjectId: string;
  onClose: () => void;
  onShared: (material: Material) => void;
}

const ACCEPT = '.pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.gif';

/** Share one file: pick it, say what it is, and optionally tag a topic. */
const ShareFileModal: React.FC<ShareFileModalProps> = ({ subjectId, onClose, onShared }) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<MaterialKind>('notes');
  const [year, setYear] = useState('');
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const material = await api.uploadMaterial(subjectId, {
        file,
        kind,
        topic: topic.trim() || undefined,
        year: kind === 'past_paper' && year ? Number(year) : undefined,
      });
      onShared(material);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share the file. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Share a file"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="share-file" loading={busy} disabled={!file}>Share</Button>
        </>
      }
    >
      <form id="share-file" onSubmit={submit} className="space-y-group">
        {error && <Alert tone="error">{error}</Alert>}
        <div>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            aria-label="File to share"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="w-full flex flex-col items-center gap-2 rounded-card border-ui border-dashed border-line py-8 text-ink-muted hover:bg-surface-muted transition"
          >
            <Upload className="w-5 h-5" />
            <span className="text-sm">{file ? file.name : 'Choose a file'}</span>
            {!file && <span className="text-xs text-ink-subtle">PDF, Word, PowerPoint, image or text, up to 15 MB</span>}
          </button>
        </div>

        <Field label="What is it?">
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as MaterialKind)}>
              {(Object.keys(KIND_LABELS) as MaterialKind[]).map((k) => <option key={k} value={k}>{KIND_LABELS[k].one}</option>)}
            </Select>
          )}
        </Field>

        {kind === 'past_paper' && (
          <Field label="Exam year">
            {(id) => <Input id={id} type="number" inputMode="numeric" min={1990} max={new Date().getFullYear() + 1} placeholder={String(new Date().getFullYear() - 1)} value={year} onChange={(e) => setYear(e.target.value)} />}
          </Field>
        )}

        <Field label="Topic" hint="Optional. Helps others find it.">
          {(id) => <Input id={id} value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={200} />}
        </Field>
      </form>
    </Modal>
  );
};

export default ShareFileModal;
