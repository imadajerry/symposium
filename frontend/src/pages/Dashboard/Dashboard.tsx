import React, { useState } from 'react';
import { CourseViewer, QuestionFeed, SentimentWidget, CourseUpload, LlmDialog, PeerThreads, Roadmap, SubjectTiles } from '../../components';
import { TopBar } from '../../components/layout';
import type { NavId } from '../../components/layout';
import { Alert, Spinner, Tabs } from '../../components/ui';
import { useAuth, useData } from '../../context';

interface DashboardProps {
  onAdminClick?: () => void;
}

type DiscussTab = 'questions' | 'peers';
const AI_CONTEXT: Record<NavId, string> = { roadmap: 'learning', materials: 'learning', discuss: 'discussions', insights: 'insights' };

const Dashboard: React.FC<DashboardProps> = ({ onAdminClick }) => {
  const { canManageCourses } = useAuth();
  const { isLoading, error, questions, generatedContent, courses, activeCourseId, setActiveCourseId } = useData();
  const [inSubject, setInSubject] = useState(false);
  const [page, setPage] = useState<NavId>('roadmap');
  const [discussTab, setDiscussTab] = useState<DiscussTab>('questions');
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState<string | undefined>();
  const [showCourseUpload, setShowCourseUpload] = useState(false);
  const [ratingTopicId, setRatingTopicId] = useState<string | undefined>();

  const course = courses.find((c) => c.id === activeCourseId);
  const badges: Partial<Record<NavId, number>> = {
    discuss: questions.filter((q) => !q.isAnswered).length,
    materials: canManageCourses ? generatedContent.filter((g) => g.status === 'ready_for_review').length : 0,
  };

  const openSubject = (id: string) => {
    setActiveCourseId(id);
    setPage('roadmap');
    setInSubject(true);
  };
  const go = (id: NavId) => { setPage(id); setInSubject(true); };

  return (
    <div className="min-h-screen">
      <TopBar
        subjectTitle={inSubject ? course?.title : undefined}
        active={page}
        onNavigate={setPage}
        onHome={() => setInSubject(false)}
        badges={badges}
        onAdminClick={onAdminClick}
        onToggleAi={() => { setAiTopic(undefined); setAiOpen((v) => !v); }}
      />

      <main className="max-w-6xl mx-auto px-5 sm:px-8 pt-page pb-40">
        {error && <Alert tone="error">{error}</Alert>}

        <div key={inSubject ? page : 'home'} className="animate-fade-in">
          {!inSubject && <SubjectTiles onOpen={openSubject} onAddCourse={canManageCourses ? () => setShowCourseUpload(true) : undefined} />}
          {inSubject && page === 'roadmap' && (
            <Roadmap onAskAi={(_name, topicId) => { setAiTopic(topicId); setAiOpen(true); }} onOpenMaterials={() => go('materials')} onOpenInsights={(topicId) => { setRatingTopicId(topicId); go('insights'); }} />
          )}
          {inSubject && page === 'materials' && <div className="max-w-3xl mx-auto"><CourseViewer /></div>}
          {inSubject && page === 'discuss' && (
            <div className="max-w-3xl mx-auto space-y-section">
              <Tabs
                items={[{ id: 'questions', label: 'Questions' }, { id: 'peers', label: 'Peer threads' }]}
                value={discussTab}
                onChange={setDiscussTab}
              />
              {isLoading ? <Spinner label="Loading…" /> : discussTab === 'questions' ? <QuestionFeed /> : <PeerThreads />}
            </div>
          )}
          {inSubject && page === 'insights' && (
            <div className="max-w-3xl mx-auto">{isLoading ? <Spinner label="Loading insights…" /> : <SentimentWidget initialTopicId={ratingTopicId} />}</div>
          )}
        </div>
      </main>

      {/* The AI assistant opens on request and slides over the page. */}
      {aiOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setAiOpen(false)} aria-hidden />
          <aside aria-label="AI assistant" className="fixed inset-y-0 right-0 z-50 w-[min(100vw,26rem)] bg-canvas border-l-ui border-line shadow-pop flex flex-col">
            <LlmDialog docked topicId={aiTopic} pageContext={AI_CONTEXT[inSubject ? page : 'roadmap']} onClose={() => setAiOpen(false)} />
          </aside>
        </>
      )}

      {showCourseUpload && (
        <CourseUpload onClose={() => setShowCourseUpload(false)} onSuccess={() => setShowCourseUpload(false)} />
      )}
    </div>
  );
};

export default Dashboard;
