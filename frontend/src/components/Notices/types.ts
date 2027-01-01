export interface Notice {
  id: string;
  subjectId: string;
  authorName: string;
  title: string;
  body?: string | null;
  /** Set for a deadline, empty for a plain notice. */
  dueAt?: string | null;
  createdAt: string;
}

export interface AlertItem {
  id: string;
  subjectId: string;
  subjectTitle: string;
  kind: 'notice' | 'deadline' | 'answer';
  message: string;
  createdAt: string;
  read: boolean;
}
