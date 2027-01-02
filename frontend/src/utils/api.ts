import type {
  DiscussionPost,
  AuthResponse,
  ClassGroup,
  Conversation,
  Course,
  EnrolledUser,
  GeneratedContent,
  Material,
  Question,
  Reply,
  Role,
  Syllabus,
  SyllabusTopic,
  UnderstandingAnalytics,
  Message,
  Quiz,
  Flashcard,
  FlashcardDeck,
  FlashcardDeckView,
  FlashcardGrade,
  QuestionCluster,
  QuizResult,
  TeachingInsights,
  UnderstandingEntry,
  User,
  UserSummary,
  AdminStats,
  AskOptions,
  AssistantAction,
  AssistantSuggestion,
} from '../types';
import type { AlertItem, Notice } from '../components/Notices/types';
import { config } from './config';

const TOKEN_KEY = 'symposium_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

interface RequestOptions extends RequestInit {
  auth?: boolean;
}

/** The streaming endpoint could not be used (e.g. an older backend); callers can fall back. */
export class StreamUnavailableError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Turns an error response into a readable sentence (the API sends {"message": "..."}). */
async function errorMessage(response: Response): Promise<string> {
  const text = await response.text();
  if (response.status === 429) {
    return 'Too many requests. Please wait a minute and try again.';
  }
  try {
    const body = JSON.parse(text) as { message?: string; error?: string };
    if (body.message) return body.message;
    if (body.error) return body.error;
  } catch {
    // not JSON: fall through to the raw text
  }
  return text || `Request failed with ${response.status}`;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = tokenStore.get();
  if (options.auth !== false && token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${config.apiUrl}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentLength = response.headers.get('Content-Length');
  if (contentLength === '0') {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }

  return JSON.parse(text) as T;
}

const toDate = (value: string | Date | undefined): Date => (value ? new Date(value) : new Date());

const mapQuestion = (question: Question): Question => ({
  ...question,
  courseId: question.courseId ?? question.subjectId,
  timestamp: toDate(question.createdAt ?? question.timestamp),
  replies: question.replies.map((reply) => ({
    ...reply,
    timestamp: toDate(reply.createdAt ?? reply.timestamp),
  })),
});

const mapConversation = (conversation: Conversation): Conversation => ({
  ...conversation,
  createdAt: toDate(conversation.createdAt),
  messages: conversation.messages.map((message) => ({
    ...message,
    createdAt: toDate(message.createdAt),
  })),
});

export const api = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const response = await request<AuthResponse>('/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email, password }),
    });
    tokenStore.set(response.token);
    return response;
  },

  async register(name: string, email: string, password: string, role: Role = 'student'): Promise<AuthResponse> {
    const response = await request<AuthResponse>('/auth/register', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ name, email, password, role }),
    });
    tokenStore.set(response.token);
    return response;
  },

  me: () => request<User>('/me'),
  notices: (subjectId: string) => request<Notice[]>(`/subjects/${subjectId}/notices`),
  postNotice: (subjectId: string, input: { title: string; body?: string; dueAt?: string }) =>
    request<Notice>(`/subjects/${subjectId}/notices`, { method: 'POST', body: JSON.stringify(input) }),
  deleteNotice: (noticeId: string) => request<void>(`/notices/${noticeId}`, { method: 'DELETE' }),
  alerts: () => request<AlertItem[]>('/alerts'),
  markAlertsRead: () => request<void>('/alerts/read', { method: 'POST' }),
  classes: () => request<ClassGroup[]>('/classes'),
  subjects: () => request<Course[]>('/subjects'),
  createSubject: (title: string, description: string, classId?: string | null) =>
    request<Course>('/subjects', {
      method: 'POST',
      body: JSON.stringify({ title, description, classId }),
    }),

  async uploadSyllabus(subjectId: string, payload: { file?: File | null; textContent?: string }) {
    const formData = new FormData();
    if (payload.file) formData.append('file', payload.file);
    if (payload.textContent) formData.append('textContent', payload.textContent);
    return request<Syllabus>(`/subjects/${subjectId}/syllabi`, {
      method: 'POST',
      body: formData,
    });
  },

  syllabi: (subjectId: string) => request<Syllabus[]>(`/subjects/${subjectId}/syllabi`),
  materials: (subjectId: string) => request<Material[]>(`/subjects/${subjectId}/materials`),
  searchMaterials: (subjectId: string, q: string) =>
    request<Material[]>(`/subjects/${subjectId}/materials?q=${encodeURIComponent(q)}`),
  uploadMaterial: (subjectId: string, payload: { file: File; title?: string; kind: string; year?: number; topic?: string }) => {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('kind', payload.kind);
    if (payload.title) formData.append('title', payload.title);
    if (payload.year) formData.append('year', String(payload.year));
    if (payload.topic) formData.append('topic', payload.topic);
    return request<Material>(`/subjects/${subjectId}/materials`, { method: 'POST', body: formData });
  },
  deleteMaterial: (id: string) => request<void>(`/materials/${id}`, { method: 'DELETE' }),
  /** The file needs the login token, so it is fetched and opened as a local blob. */
  async openMaterial(material: Pick<Material, 'id' | 'fileName' | 'contentType'>): Promise<void> {
    const viewable = /^(application\/pdf|image\/|text\/plain)/.test(material.contentType);
    // Open the tab now, while the click still counts, or browsers block it once the download finishes.
    const tab = viewable ? window.open('', '_blank') : null;
    try {
      const token = tokenStore.get();
      const response = await fetch(`${config.apiUrl}/materials/${material.id}/file`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const url = URL.createObjectURL(await response.blob());
      if (tab) {
        tab.location.href = url;
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = material.fileName;
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      tab?.close();
      throw error;
    }
  },
  generatedContent: (subjectId: string) => request<GeneratedContent[]>(`/subjects/${subjectId}/generated-content`),
  updateGeneratedContent: (contentId: string, status: string | undefined, contentJson?: string) =>
    request<GeneratedContent>(`/generated-content/${contentId}`, {
      method: 'PUT',
      body: JSON.stringify({ status, contentJson }),
    }),

  /** Improvement 1 & 2: fetch canonical topics extracted from approved content. */
  syllabusTopics: (subjectId: string) =>
    request<SyllabusTopic[]>(`/subjects/${subjectId}/syllabus-topics`),

  /** Improvement 2: teacher marks a topic covered. */
  coverTopic: (subjectId: string, topicId: string, coveredOn?: string) =>
    request<SyllabusTopic>(`/subjects/${subjectId}/syllabus-topics/${topicId}/cover`, {
      method: 'PATCH',
      body: JSON.stringify(coveredOn ? { coveredOn } : {}),
    }),

  /** Improvement 4: trigger LLM re-generation for a syllabus. */
  regenerateSyllabus: (subjectId: string, syllabusId: string) =>
    request<void>(`/subjects/${subjectId}/syllabi/${syllabusId}/regenerate`, { method: 'POST' }),

  async questions(subjectId: string): Promise<Question[]> {
    const questions = await request<Question[]>(`/subjects/${subjectId}/questions`);
    return questions.map(mapQuestion);
  },
  createQuestion: (subjectId: string, content: string) =>
    request<Question>(`/subjects/${subjectId}/questions`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }).then(mapQuestion),
  addReply: (questionId: string, content: string) =>
    request<Reply>(`/questions/${questionId}/replies`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  async conversations(subjectId: string): Promise<Conversation[]> {
    const conversations = await request<Conversation[]>(`/subjects/${subjectId}/conversations`);
    return conversations.map(mapConversation);
  },
  createConversation: (subjectId: string, title: string, scope: 'subject' | 'llm' = 'llm') =>
    request<Conversation>(`/subjects/${subjectId}/conversations`, {
      method: 'POST',
      body: JSON.stringify({ title, scope }),
    }).then(mapConversation),
  /**
   * Sends a message to an AI conversation and streams the answer: onToken receives each piece of
   * text as the model writes it. Resolves with the saved assistant message.
   */
  async streamMessage(conversationId: string, content: string, onToken: (text: string) => void, opts: AskOptions = {}): Promise<Message> {
    const headers = new Headers({ 'Content-Type': 'application/json', Accept: 'text/event-stream' });
    const token = tokenStore.get();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch(`${config.apiUrl}/conversations/${conversationId}/messages/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ content, mode: opts.mode, topicId: opts.topicId }),
    });
    if (!response.ok || !response.body) {
      throw new StreamUnavailableError(await errorMessage(response), response.status);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let saved: Message | null = null;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // SSE events are separated by a blank line
      let boundary: number;
      while ((boundary = buffer.search(/\r?\n\r?\n/)) !== -1) {
        const rawEvent = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary).replace(/^\r?\n\r?\n/, '');
        let event = 'message';
        const dataLines: string[] = [];
        for (const line of rawEvent.split(/\r?\n/)) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
        }
        if (dataLines.length === 0) continue;
        const data = JSON.parse(dataLines.join('\n'));
        if (event === 'token') onToken(data.t as string);
        else if (event === 'actions') opts.onActions?.(data as AssistantAction[]);
        else if (event === 'done') saved = data as Message;
        else if (event === 'error') throw new Error(data.message ?? 'The AI assistant hit an error.');
      }
    }
    if (!saved) throw new Error('The AI answer was interrupted. Please try again.');
    return saved;
  },
  addMessage: (conversationId: string, content: string, opts: AskOptions = {}) =>
    request(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, mode: opts.mode, topicId: opts.topicId }),
    }),
  assistantSuggestions: (subjectId: string, topicId?: string) =>
    request<AssistantSuggestion[]>(`/subjects/${subjectId}/assistant/suggestions${topicId ? `?topicId=${topicId}` : ''}`),

  async peerThreads(): Promise<Conversation[]> {
    const conversations = await request<Conversation[]>('/peer-threads');
    return conversations.map(mapConversation);
  },
  createPeerThread: (title: string) =>
    request<Conversation>('/peer-threads', {
      method: 'POST',
      body: JSON.stringify({ title }),
    }).then(mapConversation),
  replyPeerThread: (threadId: string, content: string) =>
    request(`/peer-threads/${threadId}/replies`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  submitUnderstanding: (subjectId: string, payload: { topic: string; topicId?: string | null; level: string; note?: string; tags: string[] }) =>
    request<UnderstandingEntry>(`/subjects/${subjectId}/understanding`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  myUnderstanding: (subjectId: string) => request<UnderstandingEntry[]>(`/subjects/${subjectId}/understanding/me`),
  understandingAnalytics: (subjectId: string) =>
    request<UnderstandingAnalytics>(`/subjects/${subjectId}/analytics/understanding`),
  /** Downloads a teacher CSV export (needs the sign-in header, so it can't be a plain link). */
  downloadExport: async (subjectId: string, kind: 'quiz-results' | 'understanding') => {
    const token = tokenStore.get();
    const response = await fetch(`${config.apiUrl}/subjects/${subjectId}/export/${kind}.csv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) throw new Error(await errorMessage(response));
    const match = /filename="?([^";]+)"?/.exec(response.headers.get('Content-Disposition') ?? '');
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = match?.[1] ?? `${kind}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
  teachingInsights: (subjectId: string) =>
    request<TeachingInsights>(`/subjects/${subjectId}/analytics/insights`, { method: 'POST' }),
  questionClusters: (subjectId: string) =>
    request<QuestionCluster[]>(`/subjects/${subjectId}/questions/clusters`),
  createQuiz: (subjectId: string, payload: { topic: string; topicId?: string | null; count?: number }) =>
    request<Quiz>(`/subjects/${subjectId}/quizzes`, { method: 'POST', body: JSON.stringify(payload) }),
  submitQuiz: (quizId: string, answers: Array<number | null>) =>
    request<QuizResult>(`/quizzes/${quizId}/attempts`, { method: 'POST', body: JSON.stringify({ answers }) }),

  flashcardDecks: (subjectId: string) => request<FlashcardDeck[]>(`/subjects/${subjectId}/flashcards`),
  createFlashcards: (subjectId: string, payload: { topic?: string; topicId?: string | null; notes?: string; count?: number }) =>
    request<FlashcardDeckView>(`/subjects/${subjectId}/flashcards`, { method: 'POST', body: JSON.stringify(payload) }),
  flashcardDeck: (deckId: string) => request<FlashcardDeckView>(`/flashcard-decks/${deckId}`),
  deleteFlashcardDeck: (deckId: string) => request<void>(`/flashcard-decks/${deckId}`, { method: 'DELETE' }),
  dueFlashcards: (subjectId: string, deckId?: string) =>
    request<{ total: number; cards: Flashcard[] }>(`/subjects/${subjectId}/flashcards/due${deckId ? `?deckId=${deckId}` : ''}`),
  reviewFlashcard: (cardId: string, grade: FlashcardGrade) =>
    request<{ intervalDays: number; dueAt: string }>(`/flashcards/${cardId}/review`, { method: 'POST', body: JSON.stringify({ grade }) }),
  discussion: (subjectId: string) => request<DiscussionPost[]>(`/subjects/${subjectId}/discussion`),
  discussionNews: (subjectId: string) => request<{ count: number }>(`/subjects/${subjectId}/discussion/news`),
  discussionSeen: (subjectId: string) => request<void>(`/subjects/${subjectId}/discussion/seen`, { method: 'PUT' }),
  createPost: (subjectId: string, content: string, topicId?: string) =>
    request<{ id: string }>(`/subjects/${subjectId}/discussion`, { method: 'POST', body: JSON.stringify({ content, topicId: topicId || null }) }),
  createPostReply: (postId: string, content: string) =>
    request<{ id: string }>(`/discussion/${postId}/replies`, { method: 'POST', body: JSON.stringify({ content }) }),
  toggleHelpful: (type: 'question' | 'reply', id: string) =>
    request<{ helpful: boolean }>(`/discussion/${type}/${id}/helpful`, { method: 'POST' }),
  reportPost: (type: 'question' | 'reply', id: string) =>
    request<void>(`/discussion/${type}/${id}/report`, { method: 'POST' }),
  dismissReports: (type: 'question' | 'reply', id: string) =>
    request<void>(`/discussion/${type}/${id}/dismiss-reports`, { method: 'POST' }),
  setBestAnswer: (postId: string, replyId: string | null) =>
    request<void>(`/discussion/${postId}/best-answer`, { method: 'PUT', body: JSON.stringify({ replyId }) }),
  deletePost: (postId: string) => request<void>(`/discussion/${postId}`, { method: 'DELETE' }),
  deletePostReply: (replyId: string) => request<void>(`/discussion/replies/${replyId}`, { method: 'DELETE' }),

  users: (search?: string) =>
    request<UserSummary[]>(`/users${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  enrollments: (subjectId: string) => request<EnrolledUser[]>(`/subjects/${subjectId}/enrollments`),
  enroll: (subjectId: string, userId: string, role: string) =>
    request<void>(`/subjects/${subjectId}/enrollments`, {
      method: 'POST',
      body: JSON.stringify({ userId, role }),
    }),
  unenroll: (subjectId: string, userId: string) =>
    request<void>(`/subjects/${subjectId}/enrollments/${userId}`, { method: 'DELETE' }),
  deleteSubject: (subjectId: string) =>
    request<void>(`/subjects/${subjectId}`, { method: 'DELETE' }),

  updateUserRole: (userId: string, role: string) =>
    request<void>(`/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  deleteUser: (userId: string) =>
    request<void>(`/admin/users/${userId}`, { method: 'DELETE' }),
  adminStats: () => request<AdminStats>('/admin/stats'),
};
