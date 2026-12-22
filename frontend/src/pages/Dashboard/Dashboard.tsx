import React, { useState } from 'react';
import { Bot, X } from 'lucide-react';
import {
  CourseViewer,
  QuestionFeed,
  SentimentWidget,
  CourseUpload,
  LlmDialog,
  PeerThreads,
  Overview,
} from '../../components';
import { NAV, SubjectNav } from '../../components/layout';
import type { NavId } from '../../components/layout';
import { Alert, Spinner, Tabs, ThemeToggle } from '../../components/ui';
import { useAuth, useData } from '../../context';

interface DashboardProps {
  onAdminClick?: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({ onAdminClick }) => {
  const { canManageCourses } = useAuth();
  const { isLoading, error, questions, generatedContent, courses, activeCourseId, setActiveCourseId } = useData();
  const [showCourseUpload, setShowCourseUpload] = useState(false);
  const [activeTab, setActiveTab] = useState<NavId>('overview');
  const [aiOpen, setAiOpen] = useState(true);

  const badges: Partial<Record<NavId, number>> = {
    discussions: questions.filter((q) => !q.isAnswered).length,
    learning: canManageCourses ? generatedContent.filter((g) => g.status === 'ready_for_review').length : 0,
  };
  const pageContext = activeTab === 'overview' ? 'learning' : activeTab === 'peers' ? 'discussions' : activeTab;

  return (
    <div className="min-h-screen flex">
      <SubjectNav
        active={activeTab}
        onNavigate={setActiveTab}
        badges={badges}
        onAddCourse={canManageCourses ? () => setShowCourseUpload(true) : undefined}
        onAdminClick={onAdminClick}
        aiOpen={aiOpen}
        onToggleAi={() => setAiOpen((v) => !v)}
      />

      <main className="flex-1 min-w-0 px-4 md:px-8 py-6 flex flex-col gap-5">
        {/* Small screens: the rail collapses into a subject picker and tabs. */}
        <div className="lg:hidden flex flex-col gap-3">
          <div className="flex items-center gap-2">
          <select
            aria-label="Subject"
            value={activeCourseId ?? ''}
            onChange={(e) => setActiveCourseId(e.target.value)}
            className="input-glass"
          >
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <ThemeToggle />
          </div>
          <Tabs items={NAV.map(({ id, label }) => ({ id, label }))} value={activeTab} onChange={setActiveTab} />
        </div>

        {error && <Alert tone="error">{error}</Alert>}

        <div key={activeTab} className="animate-fade-in flex-1 min-h-0">
          {activeTab === 'overview' && <Overview onNavigate={setActiveTab} />}
          {activeTab === 'learning' && <CourseViewer showPicker={false} />}
          {activeTab === 'discussions' && (isLoading ? <Spinner label="Loading discussions…" /> : <QuestionFeed />)}
          {activeTab === 'peers' && (isLoading ? <Spinner label="Loading threads…" /> : <PeerThreads />)}
          {activeTab === 'insights' && (
            <div className="max-w-4xl">{isLoading ? <Spinner label="Loading insights…" /> : <SentimentWidget />}</div>
          )}
        </div>
      </main>

      {/* AI assistant, docked on the right on large screens */}
      {aiOpen && (
        <aside aria-label="AI assistant" className="hidden xl:flex w-[340px] shrink-0 border-l-ui border-line bg-canvas h-screen sticky top-0 flex-col">
          <LlmDialog docked pageContext={pageContext} onClose={() => setAiOpen(false)} />
        </aside>
      )}
      {/* Below xl the assistant is a floating launcher, as before. */}
      <div className="xl:hidden fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
        {aiOpen && (
          <div className="w-80 sm:w-96 rounded-card overflow-hidden bg-surface border-ui border-line shadow-pop">
            <LlmDialog pageContext={pageContext} onClose={() => setAiOpen(false)} />
          </div>
        )}
        <button
          onClick={() => setAiOpen(!aiOpen)}
          className="w-14 h-14 rounded-full flex items-center justify-center bg-accent text-black border-ui border-line shadow-btn"
          aria-label={aiOpen ? 'Close AI assistant' : 'Open AI assistant'}
        >
          {aiOpen ? <X className="w-6 h-6" /> : <Bot className="w-6 h-6" />}
        </button>
      </div>

      {showCourseUpload && (
        <CourseUpload onClose={() => setShowCourseUpload(false)} onSuccess={() => setShowCourseUpload(false)} />
      )}
    </div>
  );
};

export default Dashboard;
