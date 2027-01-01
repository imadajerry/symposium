import React, { useRef, useState } from 'react';
import { Check, Upload } from 'lucide-react';
import { useData } from '../../context';
import type { Course } from '../../types';
import { logger } from '../../utils/config';
import { Button, Field, Input, Modal, Textarea } from '../ui';

interface CourseUploadProps {
  onClose: () => void;
  onSuccess?: (course: Course) => void;
}

type Mode = 'text' | 'file';

/** Add a subject: a title, then the syllabus either pasted as text or uploaded as a PDF, Word document or image. */
const CourseUpload: React.FC<CourseUploadProps> = ({ onClose, onSuccess }) => {
  const { addCourse } = useData();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>('text');
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', textContent: '' });

  const canSubmit = form.title.trim().length > 0 && !isProcessing;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setIsProcessing(true);
    try {
      const course = await addCourse({
        title: form.title,
        description: form.description,
        textContent: mode === 'text' ? form.textContent : undefined,
        file: mode === 'file' ? file : null,
      });
      logger.log('Course created:', course.title);
      onSuccess?.(course);
      onClose();
    } catch (error) {
      logger.error('Failed to create course:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  const modeButton = (value: Mode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => { setMode(value); setFile(null); }}
      className={mode === value ? 'text-ink font-semibold border-b-[3px] border-brand-600 pb-1' : 'text-ink-muted hover:text-ink pb-1 border-b-[3px] border-transparent'}
    >{label}</button>
  );

  return (
    <Modal
      title="Add a subject"
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="add-subject" loading={isProcessing} disabled={!canSubmit} icon={isProcessing ? undefined : <Check className="w-4 h-4" />}>Create subject</Button>
        </>
      }
    >
      <form id="add-subject" onSubmit={handleSubmit} className="space-y-group">
        <Field label="Title">
          {(id) => <Input id={id} className="h-12" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Introduction to Physics" required autoFocus />}
        </Field>
        <Field label="Description" hint="Optional">
          {(id) => <Input id={id} className="h-12" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />}
        </Field>

        <div>
          <div className="flex gap-6 mb-stack">
            {modeButton('text', 'Paste the syllabus')}
            {modeButton('file', 'Upload a file')}
          </div>
          {mode === 'text' ? (
            <Textarea
              aria-label="Syllabus"
              className="min-h-[180px] resize-y"
              placeholder="Paste or type your course syllabus here…"
              value={form.textContent}
              onChange={(e) => setForm((f) => ({ ...f, textContent: e.target.value }))}
            />
          ) : (
            <>
              <input ref={fileInputRef} type="file" accept=".pdf,.docx,image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full p-10 border-ui border-dashed border-line/60 rounded-card text-ink-muted hover:text-ink hover:border-line flex flex-col items-center gap-2"
              >
                {file ? (
                  <span className="flex items-center gap-2 text-success font-medium"><Check className="w-5 h-5" />{file.name}</span>
                ) : (
                  <>
                    <Upload className="w-6 h-6" />
                    <span>Choose a PDF, Word document or image</span>
                    <span className="text-xs text-ink-subtle">Scanned pages are read by AI</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </form>
    </Modal>
  );
};

export default CourseUpload;
