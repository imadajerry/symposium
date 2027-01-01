import React from 'react';
import classNames from 'classnames';
import { ArrowRight, Plus } from 'lucide-react';
import { useAuth, useData } from '../../context';
import { tileClass } from '../ui';

interface SubjectTilesProps {
  onOpen: (courseId: string) => void;
  onAddCourse?: () => void;
}

/** Home: one big tile per subject. Pick one to open its roadmap. */
/** First name, skipping a leading title such as "Prof." or "Dr.". */
const firstName = (name = '') => {
  const parts = name.trim().split(/\s+/);
  return /^(prof|dr|mr|mrs|ms|mx)\.?$/i.test(parts[0]) && parts.length > 1 ? parts[1] : parts[0];
};

const SubjectTiles: React.FC<SubjectTilesProps> = ({ onOpen, onAddCourse }) => {
  const { user, canManageCourses } = useAuth();
  const { courses } = useData();

  return (
    <div>
      <h1 className="font-display text-4xl font-semibold tracking-tight">Hi {firstName(user?.name)}</h1>
      {courses.length === 0 && (
        <p className="mt-3 text-ink-muted">{canManageCourses ? 'Add your first subject to get started.' : 'You are not enrolled in any subject yet.'}</p>
      )}
      <ul className="mt-section grid sm:grid-cols-2 gap-8">
        {courses.map((course, i) => (
          <li key={course.id}>
            <button
              onClick={() => onOpen(course.id)}
              className={classNames(
                'w-full h-full min-h-[220px] text-left p-8 rounded-card border-ui border-line shadow-card text-ink flex flex-col justify-between gap-8 transition hover:-translate-y-0.5',
                tileClass(i),
              )}
            >
              <span className="font-display text-2xl font-semibold leading-tight">{course.title}</span>
              <ArrowRight className="w-5 h-5" aria-hidden />
            </button>
          </li>
        ))}
        {onAddCourse && (
          <li>
            <button
              onClick={onAddCourse}
              className="w-full h-full min-h-[220px] rounded-card border-ui border-dashed border-line/60 text-ink-muted hover:text-ink hover:bg-surface flex items-center justify-center gap-2"
            >
              <Plus className="w-5 h-5" />
              <span className="font-semibold">Add a subject</span>
            </button>
          </li>
        )}
      </ul>
    </div>
  );
};

export default SubjectTiles;
