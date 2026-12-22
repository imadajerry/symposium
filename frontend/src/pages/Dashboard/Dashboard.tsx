import React, { useState } from 'react';
import { BookOpen, Bot, LayoutDashboard, LineChart, MessagesSquare, Plus, X } from 'lucide-react';
import {
  CourseViewer,
  QuestionFeed,
  SentimentWidget,
  Header,
  CourseUpload,
  LlmDialog,
  PeerThreads,
  Overview,
} from '../../components';
import { Sidebar } from '../../components/layout';
import type { NavId } from '../../components/layout';
import { Alert, Button, Spinner, Tabs } from '../../components/ui';
import type { TabItem } from '../../components/ui';
import { useAuth, useData } from '../../context';

type DashboardTab = NavId;

const TABS: TabItem<DashboardTab>[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'learning', label: 'Learning material', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'discussions', label: 'Discussions & Q&A', icon: <MessagesSquare className="w-4 h-4" /> },
  { id: 'insights', label: 'Insights', icon: <LineChart className="w-4 h-4" /> },
];

interface DashboardProps {
  onAdminClick?: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({ onAdminClick }) => {
  const { canManageCourses } = useAuth();
  const { isLoading, error } = useData();
  const [showCourseUpload, setShowCourseUpload] = useState(false);
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [isLlmOpen, setIsLlmOpen] = useState(false);

  // Prototype switch while the layout is being chosen: ?layout=top
  const sidebarLayout = new URLSearchParams(window.location.search).get('layout') !== 'top';

  const content = (
    <>
        {error && <Alert tone="error">{error}</Alert>}
        <main className="min-h-[600px] animate-fade-in" key={activeTab}>
          {activeTab === 'overview' && <Overview onNavigate={setActiveTab} />}
          {activeTab === 'learning' && <CourseViewer showPicker={!sidebarLayout} />}

          {activeTab === 'discussions' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-220px)] min-h-[600px]">
              <div className="lg:col-span-8 h-full flex flex-col">
                {isLoading ? <Spinner label="Loading discussions…" /> : <QuestionFeed />}
              </div>
              <div className="lg:col-span-4 h-full flex flex-col gap-4 overflow-y-auto">
                {!isLoading && <PeerThreads />}
              </div>
            </div>
          )}

          {activeTab === 'insights' && (
            <div className="max-w-4xl mx-auto">
              {isLoading ? <Spinner label="Loading insights…" /> : <SentimentWidget />}
            </div>
          )}
        </main>
    </>
  );

  return (
    <div className={sidebarLayout ? 'min-h-screen flex' : 'min-h-screen'}>
      {sidebarLayout ? (
        <>
          <Sidebar active={activeTab} onNavigate={setActiveTab} onAddCourse={canManageCourses ? () => setShowCourseUpload(true) : undefined} onAdminClick={onAdminClick} />
          <div className="flex-1 min-w-0 px-6 lg:px-10 py-8 flex flex-col gap-5">{content}</div>
        </>
      ) : (
        <>
          <Header onAdminClick={onAdminClick} />
          <div className="max-w-[1400px] mx-auto px-4 md:px-8 py-6 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <Tabs items={TABS} value={activeTab} onChange={setActiveTab} />
              {canManageCourses && (
                <Button icon={<Plus className="w-4 h-4" />} onClick={() => setShowCourseUpload(true)}>Add course</Button>
              )}
            </div>
            {content}
          </div>
        </>
      )}

      {/* AI assistant launcher */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">
        {isLlmOpen && (
          <div className="w-80 sm:w-96 rounded-card overflow-hidden bg-surface border border-line shadow-pop animate-fade-in">
            <LlmDialog pageContext={activeTab} onClose={() => setIsLlmOpen(false)} />
          </div>
        )}
        <button
          onClick={() => setIsLlmOpen(!isLlmOpen)}
          className="w-14 h-14 rounded-full flex items-center justify-center bg-brand-600 text-white shadow-pop hover:bg-brand-700 transition-colors"
          aria-label={isLlmOpen ? 'Close AI assistant' : 'Open AI assistant'}
          title="AI Learning Assistant"
        >
          {isLlmOpen ? <X className="w-6 h-6" /> : <Bot className="w-6 h-6" />}
        </button>
      </div>

      {showCourseUpload && (
        <CourseUpload onClose={() => setShowCourseUpload(false)} onSuccess={() => setShowCourseUpload(false)} />
      )}
    </div>
  );
};

export default Dashboard;
