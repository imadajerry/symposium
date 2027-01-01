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
const SubjectTiles: React.FC<SubjectTilesProps> = ({ onOpen, onAddCourse }) => {
  const { user, canManageCourses } = useAuth();
  const { courses } = useData();

  return (
    <div>
      <h1 className="font-display text-4xl font-semibold tracking-tight">Hi {user?.name.split(' ')[0]}.</h1>
      <p className="mt-1 text-lg text-ink-muted">{courses.length ? 'Pick a subject.' : canManageCourses ? 'Add your first subject to get started.' : 'You are not enrolled in any subject yet.'}</p>
      <ul className="mt-8 grid sm:grid-cols-2 gap-5">
        {courses.map((course, i) => (
          <li key={course.id}>
            <button
              onClick={() => onOpen(course.id)}
              className={classNames(
                'w-full h-full min-h-[190px] text-left p-6 rounded-card border-ui border-line shadow-card text-ink flex flex-col justify-between gap-6 transition hover:-translate-y-0.5',
                tileClass(i),
              )}
            >
              <span>
                <span className="block font-display text-2xl font-semibold leading-tight">{course.title}</span>
                <span className="mt-2 block text-sm opacity-80 line-clamp-2">{course.description}</span>
              </span>
              <span className="flex items-center gap-2 text-sm font-semibold">Open roadmap <ArrowRight className="w-4 h-4" /></span>
            </button>
          </li>
        ))}
        {onAddCourse && (
          <li>
            <button
              onClick={onAddCourse}
              className="w-full h-full min-h-[190px] rounded-card border-ui border-dashed border-line text-ink-muted hover:text-ink hover:bg-surface flex flex-col items-center justify-center gap-2"
            >
              <Plus className="w-6 h-6" />
              <span className="font-semibold">Add a subject</span>
            </button>
          </li>
        )}
      </ul>
    </div>
  );
};

export default SubjectTiles;
