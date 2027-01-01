import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { Check, X } from 'lucide-react';
import type { Quiz, QuizResult } from '../../types';
import { api } from '../../utils/api';
import { Alert, Button, Modal, Spinner } from '../ui';

interface PracticeQuizModalProps {
  subjectId: string;
  topic: string;
  topicId: string | null;
  onClose: () => void;
  /** Called after grading; the score is also saved as an understanding check-in. */
  onGraded?: (result: QuizResult) => void;
}


const PracticeQuizModal: React.FC<PracticeQuizModalProps> = ({ subjectId, topic, topicId, onClose, onGraded }) => {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<Array<number | null>>([]);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setResult(null);
    api.createQuiz(subjectId, { topic, topicId })
      .then((q) => {
        if (cancelled) return;
        setQuiz(q);
        setAnswers(q.questions.map(() => null));
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Could not create a quiz.'))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [subjectId, topic, topicId, attempt]);

  const answeredAll = answers.length > 0 && answers.every((a) => a !== null);

  const submit = async () => {
    if (!quiz) return;
    setSubmitting(true);
    setError(null);
    try {
      const graded = await api.submitQuiz(quiz.id, answers);
      setResult(graded);
      onGraded?.(graded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit the quiz.');
    } finally {
      setSubmitting(false);
    }
  };

  const footer = result || (error && !quiz) ? (
    <>
      <Button variant="ghost" onClick={() => setAttempt((n) => n + 1)}>New quiz</Button>
      <Button onClick={onClose}>Done</Button>
    </>
  ) : (
    <Button onClick={submit} loading={submitting} disabled={!answeredAll || loading}>
      {answeredAll ? 'Check answers' : 'Answer every question'}
    </Button>
  );

  // Portal to <body> so the overlay isn't trapped inside a transformed ancestor.
  return createPortal(
    <Modal title={quiz?.topic || topic || 'Your weakest topic'} onClose={onClose} size="lg" footer={footer}>
      <div className="space-y-group">
        {loading && <Spinner label="Writing questions from your course material…" />}
        {error && <Alert tone="error">{error}</Alert>}

        {result && (
          <div>
            <p className="font-display text-4xl font-semibold">{result.score} / {result.total}</p>
            <p className="text-ink-muted mt-1">
              Saved as <span className="capitalize font-medium text-ink">{result.level}</span> so your teacher can see which topics need more work.
            </p>
          </div>
        )}

        {!loading && quiz && quiz.questions.map((q, qi) => {
          const graded = result?.results[qi];
          return (
            <section key={qi} className="space-y-stack">
              <p className="font-medium">{qi + 1}. {q.question}</p>
              <div className="grid gap-2">
                {q.options.map((option, oi) => {
                  const chosen = answers[qi] === oi;
                  const isAnswer = graded && graded.answerIndex === oi;
                  const isWrongChoice = graded && chosen && !graded.correct;
                  return (
                    <button
                      key={oi}
                      type="button"
                      disabled={!!result}
                      onClick={() => setAnswers((prev) => prev.map((a, i) => (i === qi ? oi : a)))}
                      className={classNames(
                        'text-left rounded-ctl border-ui px-4 py-3 flex items-center gap-3 transition-colors',
                        isAnswer ? 'border-success bg-success-soft'
                          : isWrongChoice ? 'border-danger bg-danger-soft'
                          : chosen ? 'border-line bg-surface-muted font-medium'
                          : 'border-line/30 hover:border-line/70',
                      )}
                    >
                      <span className="flex-1">{option}</span>
                      {isAnswer && <Check className="w-4 h-4 text-success shrink-0" />}
                      {isWrongChoice && <X className="w-4 h-4 text-danger shrink-0" />}
                    </button>
                  );
                })}
              </div>
              {graded?.explanation && <p className="text-sm text-ink-muted">{graded.explanation}</p>}
            </section>
          );
        })}
      </div>
    </Modal>,
    document.body,
  );
};

export default PracticeQuizModal;
