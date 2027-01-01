import React, { useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronRight, Pencil, RefreshCw, Trash2, Users, X } from 'lucide-react';
import { useAuth, useData } from '../../context';
import EnrollmentModal from '../EnrollmentModal';
import ContentEditor from '../ContentEditor';
import GeneratedContentViewer from '../GeneratedContentViewer';
import { Button, EmptyState } from '../ui';

const CourseViewer: React.FC = () => {
  const { canManageCourses } = useAuth();
  const {
    courses,
    activeCourseId,
    generatedContent,
    syllabi,
    materials,
    approveGeneratedContent,
    rejectGeneratedContent,
    editGeneratedContent,
    removeCourse,
    regenerateSyllabus,
  } = useData();
  const activeCourse = courses.find((c) => c.id === activeCourseId);
  const [showEnrollmentModal, setShowEnrollmentModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [openContent, setOpenContent] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const handleRetry = async (syllabusId: string) => {
    if (!activeCourse) return;
    setRetrying(syllabusId);
    try {
      await regenerateSyllabus(activeCourse.id, syllabusId);
    } finally {
      setRetrying(null);
    }
  };

  const handleDeleteCourse = async () => {
    if (!activeCourse) return;
    setIsDeleting(true);
    try {
      await removeCourse(activeCourse.id);
      setConfirmDelete(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const statusLabel = (status: string) => (status === 'ready_for_review' ? (canManageCourses ? 'Waiting for your review' : 'Waiting for review') : status.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()));
  // Name generated content after the syllabus file it came from, else "Course outline".
  const contentTitle = (content: { syllabusId?: string }) =>
    syllabi.find((sy) => sy.id === content.syllabusId)?.fileName || activeCourse?.title || 'Course outline';
  const heading = 'font-display text-2xl font-semibold';

  if (!activeCourse) {
    return <EmptyState title="No subject selected" description="Pick a subject from the home screen." />;
  }

  return (
    <div className="max-w-3xl space-y-section">
      <header className="flex items-start justify-between gap-6 flex-wrap">
        <div className="min-w-0">
          <h1 className="font-display text-4xl font-semibold tracking-tight">Materials</h1>
          <p className="mt-2 text-ink-muted max-w-xl">{activeCourse.description}</p>
        </div>
        {canManageCourses && (
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="sm" icon={<Users className="w-4 h-4" />} onClick={() => setShowEnrollmentModal(true)}>Manage enrollment</Button>
            {confirmDelete ? (
              <div className="flex items-center gap-3 text-sm">
                <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
                <span className="text-danger font-medium">Delete this course?</span>
                <Button variant="danger" size="sm" loading={isDeleting} onClick={handleDeleteCourse}>{isDeleting ? 'Deleting…' : 'Yes, delete'}</Button>
                <Button variant="ghost" size="sm" disabled={isDeleting} onClick={() => setConfirmDelete(false)}>Cancel</Button>
              </div>
            ) : (
              <Button variant="ghost" size="sm" aria-label="Delete this course" title="Delete this course" onClick={() => setConfirmDelete(true)}><Trash2 className="w-4 h-4" /></Button>
            )}
          </div>
        )}
      </header>

      <section>
        <h2 className={heading}>Syllabus</h2>
        {syllabi.length === 0 ? (
          <p className="mt-group text-ink-muted">No syllabus uploaded for this subject yet.</p>
        ) : (
          <ul className="mt-group space-y-group">
            {syllabi.map((syllabus) => (
              <li key={syllabus.id}>
                <div className="flex justify-between items-baseline gap-4">
                  <span className="text-lg truncate">{syllabus.fileName}</span>
                  {syllabus.status === 'processing' ? (
                    <span className="flex items-center gap-2 text-sm text-ink-muted whitespace-nowrap"><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Processing with AI…</span>
                  ) : syllabus.status === 'failed' ? (
                    <span className="text-sm font-semibold text-danger">Failed</span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-sm text-success"><Check className="w-3.5 h-3.5" /> Ready</span>
                  )}
                </div>
                {syllabus.status === 'failed' && syllabus.errorMessage && <p className="mt-1 text-sm text-danger">{syllabus.errorMessage}</p>}
                {syllabus.status === 'failed' && canManageCourses && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-stack"
                    loading={retrying === syllabus.id}
                    icon={retrying === syllabus.id ? undefined : <RefreshCw className="w-3.5 h-3.5" />}
                    onClick={() => handleRetry(syllabus.id)}
                  >Retry generation</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className={heading}>Generated content</h2>
        {generatedContent.length === 0 ? (
          <p className="mt-group text-ink-muted">It appears here once your syllabus has been processed.</p>
        ) : (
          <ul className="mt-group space-y-group">
            {generatedContent.map((content) => {
              const open = openContent === content.id;
              const review = content.status === 'ready_for_review' && canManageCourses;
              const editable = canManageCourses && ['ready_for_review', 'approved', 'rejected'].includes(content.status);
              return (
                <li key={content.id}>
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <button onClick={() => setOpenContent(open ? null : content.id)} aria-expanded={open} className="flex items-center gap-2 text-lg text-left">
                      {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      <span>{contentTitle(content)}</span>
                      <span className="text-sm text-ink-muted">{statusLabel(content.status)}</span>
                    </button>
                    {(review || editable) && (
                      <div className="flex gap-3">
                        {editable && <Button size="sm" variant="ghost" icon={<Pencil className="w-3.5 h-3.5" />} onClick={() => setEditing(content.id)}>Edit</Button>}
                        {review && <>
                        <Button size="sm" variant="ghost" icon={<X className="w-3.5 h-3.5" />} onClick={() => rejectGeneratedContent(content.id)}>Reject</Button>
                        <Button size="sm" icon={<Check className="w-3.5 h-3.5" />} onClick={() => approveGeneratedContent(content.id)}>Approve &amp; publish</Button>
                        </>}
                      </div>
                    )}
                  </div>
                  {open && <div className="mt-group"><GeneratedContentViewer contentJson={content.contentJson} /></div>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {materials.length > 0 && (
        <section>
          <h2 className={heading}>Files</h2>
          <ul className="mt-group space-y-stack">
            {materials.map((material) => <li key={material.id} className="text-lg">{material.title}</li>)}
          </ul>
        </section>
      )}

      {editing && (() => {
        const target = generatedContent.find((c) => c.id === editing);
        return target ? (
          <ContentEditor
            contentJson={target.contentJson}
            published={target.status === 'approved'}
            onSave={(json) => editGeneratedContent(target.id, json)}
            onClose={() => setEditing(null)}
          />
        ) : null;
      })()}

      {showEnrollmentModal && <EnrollmentModal course={activeCourse} onClose={() => setShowEnrollmentModal(false)} />}
    </div>
  );
};

export default CourseViewer;
