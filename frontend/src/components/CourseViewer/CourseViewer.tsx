import React, { useState } from 'react';
import classNames from 'classnames';
import { AlertTriangle, BookOpen, Check, FileText, RefreshCw, Trash2, Users, X } from 'lucide-react';
import { useAuth, useData } from '../../context';
import EnrollmentModal from '../EnrollmentModal';
import GeneratedContentViewer from '../GeneratedContentViewer';
import { Alert, Badge, Button, Card, CardHeader, EmptyState } from '../ui';

const CourseViewer: React.FC<{ showPicker?: boolean }> = ({ showPicker = true }) => {
  const { canManageCourses } = useAuth();
  const {
    courses,
    activeCourseId,
    setActiveCourseId,
    generatedContent,
    syllabi,
    materials,
    approveGeneratedContent,
    rejectGeneratedContent,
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
    status === 'approved' ? 'success' : status === 'ready_for_review' ? 'warning' : status === 'rejected' ? 'danger' : 'neutral';

  return (
    <div className="flex flex-col gap-5">
      {/* Course picker */}
      {showPicker && <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Subjects">
        {courses.map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={activeCourseId === c.id}
            onClick={() => setActiveCourseId(c.id)}
            className={classNames(
              'px-4 py-1.5 text-sm font-semibold rounded-full whitespace-nowrap transition-colors border-ui',
              activeCourseId === c.id
                ? 'bg-accent text-black border-line shadow-btn'
                : 'bg-surface text-ink-muted border-transparent hover:bg-surface-muted',
            )}
          >
            {c.title}
          </button>
        ))}
      </div>}

      {activeCourse ? (
        <div className="w-full max-w-4xl space-y-5">
          <div className="rounded-card bg-accent text-black border-ui border-line p-6 md:p-8 shadow-card">
            <div className="relative flex items-start justify-between gap-4 flex-wrap">
              <div className="flex-1 min-w-0">
                <p className="text-xs uppercase tracking-widest opacity-70 mb-2">Subject</p>
                <h1 className="text-3xl md:text-4xl font-bold tracking-tight">{activeCourse.title}</h1>
                <p className="opacity-90 mt-2 max-w-xl">{activeCourse.description}</p>
              </div>
              {canManageCourses && (
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="secondary" size="sm" icon={<Users className="w-4 h-4" />} onClick={() => setShowEnrollmentModal(true)}>
                    Manage enrollment
                  </Button>
                  {confirmDelete ? (
                    <div className="flex items-center gap-2 bg-danger-soft border border-danger/20 rounded-ctl px-3 py-1">
                      <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
                      <span className="text-xs text-danger font-medium">Delete this course?</span>
                      <Button variant="danger" size="sm" loading={isDeleting} onClick={handleDeleteCourse}>
                        {isDeleting ? 'Deleting…' : 'Yes, delete'}
                      </Button>
                      <Button variant="secondary" size="sm" disabled={isDeleting} onClick={() => setConfirmDelete(false)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button variant="secondary" size="sm" aria-label="Delete this course" title="Delete this course" onClick={() => setConfirmDelete(true)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>

          <Card padded={false}>
            <CardHeader title="Uploaded syllabi" icon={<FileText className="w-4 h-4" />} />
            <div className="p-5">
              {syllabi.length === 0 ? (
                <p className="text-sm text-ink-subtle">No syllabus uploaded for this subject yet.</p>
              ) : (
                <ul className="space-y-2">
                  {syllabi.map((syllabus) => (
                    <li key={syllabus.id} className="flex flex-col gap-2 rounded-ctl border border-line px-4 py-3 text-sm">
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
                    <div key={content.id} className="rounded-ctl border border-line p-4 text-sm space-y-3">
                      <div className="flex justify-between items-center gap-3">
                        <Badge tone={statusTone(content.status)} className="capitalize">
                          {content.status.replaceAll('_', ' ')}
                        </Badge>
                        {content.status === 'ready_for_review' && canManageCourses && (
                          <div className="flex gap-2">
                            <Button size="sm" variant="danger" icon={<X className="w-3.5 h-3.5" />} onClick={() => rejectGeneratedContent(content.id)}>
                              Reject
                            </Button>
                            <Button size="sm" icon={<Check className="w-3.5 h-3.5" />} onClick={() => approveGeneratedContent(content.id)}>
                              Approve &amp; publish
                            </Button>
                          </div>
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
                  <li key={material.id} className="rounded-ctl bg-surface-muted px-3 py-2 text-sm">{material.title}</li>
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
