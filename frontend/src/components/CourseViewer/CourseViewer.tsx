import React, { useState } from 'react';
import classNames from 'classnames';
import { AlertTriangle, BookOpen, Check, FileText, RefreshCw, Trash2, Users } from 'lucide-react';
import { useAuth, useData } from '../../context';
import EnrollmentModal from '../EnrollmentModal';
import GeneratedContentViewer from '../GeneratedContentViewer';
import { Alert, Badge, Button, Card, CardHeader, EmptyState } from '../ui';

const CourseViewer: React.FC = () => {
  const { canManageCourses } = useAuth();
  const {
    courses,
    activeCourseId,
    setActiveCourseId,
    generatedContent,
    syllabi,
    materials,
    approveGeneratedContent,
    removeCourse,
    regenerateSyllabus,
  } = useData();
  const activeCourse = courses.find((c) => c.id === activeCourseId);
  const [showEnrollmentModal, setShowEnrollmentModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [retrying, setRetrying] = useState<string | null>(null);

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

  const statusTone = (status: string) =>
    status === 'approved' ? 'success' : status === 'ready_for_review' ? 'warning' : 'neutral';

  return (
    <div className="flex flex-col gap-5">
      {/* Course picker */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Subjects">
        {courses.map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={activeCourseId === c.id}
            onClick={() => setActiveCourseId(c.id)}
            className={classNames(
              'px-4 py-1.5 text-sm rounded-full whitespace-nowrap transition-colors border',
              activeCourseId === c.id
                ? 'bg-brand-600 text-white border-brand-600'
                : 'bg-surface text-ink-muted border-line-strong hover:bg-surface-muted',
            )}
          >
            {c.title}
          </button>
        ))}
      </div>

      {activeCourse ? (
        <div className="w-full max-w-4xl space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-ink">{activeCourse.title}</h1>
              <p className="text-ink-muted mt-1.5">{activeCourse.description}</p>
            </div>
            {canManageCourses && (
              <div className="flex items-center gap-2 shrink-0">
                <Button variant="secondary" size="sm" icon={<Users className="w-4 h-4" />} onClick={() => setShowEnrollmentModal(true)}>
                  Manage enrollment
                </Button>
                {confirmDelete ? (
                  <div className="flex items-center gap-2 bg-danger-soft border border-danger/20 rounded-lg px-3 py-1">
                    <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
                    <span className="text-xs text-danger font-medium">Delete this course?</span>
                    <Button variant="danger" size="sm" loading={isDeleting} onClick={handleDeleteCourse}>
                      {isDeleting ? 'Deleting…' : 'Yes, delete'}
                    </Button>
                    <Button variant="ghost" size="sm" disabled={isDeleting} onClick={() => setConfirmDelete(false)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button variant="ghost" size="sm" aria-label="Delete this course" title="Delete this course" onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
              </div>
            )}
          </div>

          <Card padded={false}>
            <CardHeader title="Uploaded syllabi" icon={<FileText className="w-4 h-4" />} />
            <div className="p-5">
              {syllabi.length === 0 ? (
                <p className="text-sm text-ink-subtle">No syllabus uploaded for this subject yet.</p>
              ) : (
                <ul className="space-y-2">
                  {syllabi.map((syllabus) => (
                    <li key={syllabus.id} className="flex flex-col gap-2 rounded-lg border border-line px-4 py-3 text-sm">
                      <div className="flex justify-between items-center gap-3">
                        <span className="font-medium text-ink truncate">{syllabus.fileName}</span>
                        {syllabus.status === 'processing' ? (
                          <Badge tone="warning">
                            <RefreshCw className="w-3 h-3 mr-1 animate-spin" /> Processing with AI…
                          </Badge>
                        ) : syllabus.status === 'failed' ? (
                          <Badge tone="danger">Failed</Badge>
                        ) : (
                          <Badge tone="success"><Check className="w-3 h-3 mr-1" /> Processed</Badge>
                        )}
                      </div>
                      {syllabus.status === 'failed' && syllabus.errorMessage && (
                        <Alert tone="error">{syllabus.errorMessage}</Alert>
                      )}
                      {syllabus.status === 'failed' && canManageCourses && (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="self-start"
                          loading={retrying === syllabus.id}
                          icon={retrying === syllabus.id ? undefined : <RefreshCw className="w-3.5 h-3.5" />}
                          onClick={() => handleRetry(syllabus.id)}
                        >
                          Retry generation
                        </Button>
                      )}
                      {syllabus.charCount !== undefined && syllabus.charCount > 0 && (
                        <p className="text-xs text-ink-subtle">
                          Length: <strong className="text-ink-muted">{syllabus.charCount.toLocaleString()}</strong> characters
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card padded={false}>
            <CardHeader title="Generated content" icon={<BookOpen className="w-4 h-4" />} />
            <div className="p-5">
              {generatedContent.length === 0 ? (
                <p className="text-sm text-ink-subtle">Generated content will appear here after syllabus processing.</p>
              ) : (
                <div className="space-y-4">
                  {generatedContent.map((content) => (
                    <div key={content.id} className="rounded-lg border border-line p-4 text-sm space-y-3">
                      <div className="flex justify-between items-center gap-3">
                        <Badge tone={statusTone(content.status)} className="capitalize">
                          {content.status.replaceAll('_', ' ')}
                        </Badge>
                        {content.status === 'ready_for_review' && canManageCourses && (
                          <Button size="sm" icon={<Check className="w-3.5 h-3.5" />} onClick={() => approveGeneratedContent(content.id)}>
                            Approve &amp; publish
                          </Button>
                        )}
                      </div>
                      <GeneratedContentViewer contentJson={content.contentJson} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {materials.length > 0 && (
            <Card padded={false}>
              <CardHeader title="Materials" />
              <ul className="p-5 space-y-2">
                {materials.map((material) => (
                  <li key={material.id} className="rounded-lg bg-surface-muted px-3 py-2 text-sm">{material.title}</li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      ) : (
        <Card>
          <EmptyState icon={<BookOpen className="w-5 h-5" />} title="No subject selected" description="Select or create a subject to view its material." />
        </Card>
      )}

      {showEnrollmentModal && activeCourse && (
        <EnrollmentModal course={activeCourse} onClose={() => setShowEnrollmentModal(false)} />
      )}
    </div>
  );
};

export default CourseViewer;
