# Architecture

```
React (Vite)  ->  PortalController  ->  ContentGenerationService  ->  OllamaService  ->  Gemini (primary) / Ollama (fallback)
                       |                        |                          
                       |                 generation_jobs (Postgres queue)
                       v
               PortalRepository / ChunkRepository / QuizRepository  ->  Postgres (Flyway V1..V5)
```

## Syllabus generation pipeline

1. A teacher uploads a file or pastes text (`POST /api/subjects/{id}/syllabi`). `FileStorageService` stores the file and extracts text (PDF via PDFBox, scanned PDFs/images via the Gemini vision model, `.docx`, plain text).
2. `ContentGenerationService.enqueue` marks the syllabus `processing` and inserts a row in `generation_jobs`. The request returns immediately.
3. A scheduled worker (`pollQueue`, every 3 s) claims one due job with `FOR UPDATE SKIP LOCKED` and calls `OllamaService.generateSyllabusContent`.
4. `OllamaService` splits long syllabi into chunks (`SyllabusSplitter`), asks the model for strict JSON per chunk (modules, topics, weightage), merges and normalises the result. Gemini is used when `GEMINI_API_KEY` is set, otherwise Ollama.
5. On success the JSON and the raw model output are stored in `generated_content` as `ready_for_review`, the syllabus becomes `processed`, and the job is `done`.
6. On failure the job is re-queued after 30 s, then 2 min (3 attempts total). After the last attempt the syllabus is `failed` with the error shown to the teacher.

Jobs live in Postgres, so a restart (e.g. Render redeploy or free-plan sleep) does not lose them: jobs left `running` are re-queued at startup, and any job running for over 20 minutes is re-queued by the worker.
Teachers can inspect jobs at `GET /api/subjects/{id}/generation-jobs`. `POST /api/syllabi/{id}/regenerate` queues a new job.

## Teacher review (state machine)

```
processing -> ready_for_review -> approved
                    |                |
                    +--> rejected <--+   (a teacher can move any decision back to ready_for_review)
failed
```

- Teachers set `ready_for_review`, `approved` or `rejected` with `PUT /api/generated-content/{id}`; any other status is a 400, and non-teachers get 403.
- `GET /api/subjects/{id}/generated-content` returns every status to teachers but only `approved` to students (`ContentReview.isVisible`).
- Approval also copies the topics into `syllabus_topics` and re-indexes the subject for the AI assistant. Only approved content and teacher materials are searchable by students.

## AI assistant (retrieval)

Approved content and materials are split into chunks (`TextChunker`), embedded (`EmbeddingService`) and stored in `content_chunks` (V3). A question is rewritten with the chat history, matched by embedding similarity plus keyword score (`Ranking`, `RetrievalService`), and the top diverse chunks are passed to the model with citations. Answers stream word by word over SSE.

## Auth

`AuthService` verifies a bcrypt password and returns an HS256 JWT from `JwtService` carrying `sub`, `email`, `role`, `exp`. `JwtAuthenticationFilter` validates it on every request; the frontend keeps it in `frontend/src/utils/auth.ts` and sends it as a bearer token. Public sign-up always creates a student; teachers and admins are promoted by an admin or `ADMIN_EMAILS`. Rate limits: `RateLimitFilter`.

## The `.agents/skills` folder

These are third-party Neon agent skills (see `skills-lock.json`) used by coding assistants when working on this repo. They are not part of the running application.

## How to verify it works

1. Start Postgres and run `mvn spring-boot:run` in `backend` (set `GEMINI_API_KEY`, or run Ollama locally). Run `npm run dev` in `frontend`.
2. Sign in as the demo teacher `sarah@symposium.edu` and upload a syllabus. It shows as processing, then the generated content appears as `ready for review`.
3. Sign in as the demo student `alex@student.com`: the content is not visible yet.
4. As the teacher, click Approve & Publish (or Reject). The student now sees approved content only.
5. `mvn test` in `backend` runs the unit tests (no database or API key needed).
