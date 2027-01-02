import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft } from 'lucide-react';
import type { Flashcard, FlashcardDeck, FlashcardDeckView, FlashcardGrade } from '../../types';
import { api } from '../../utils/api';
import { Alert, Button, Modal, Spinner, Textarea } from '../ui';

interface FlashcardsModalProps {
  subjectId: string;
  /** Topic chosen in the widget; pre-fills the new deck. */
  topic: string;
  topicId: string | null;
  /** Start straight in review mode. */
  startReview?: boolean;
  onClose: () => void;
  onDueChange?: (due: number) => void;
}

type View =
  | { name: 'home' }
  | { name: 'create' }
  | { name: 'deck'; deck: FlashcardDeckView }
  | { name: 'review'; deckId?: string };

const GRADES: Array<{ grade: FlashcardGrade; label: string }> = [
  { grade: 'again', label: 'Again' },
  { grade: 'hard', label: 'Hard' },
  { grade: 'good', label: 'Good' },
  { grade: 'easy', label: 'Easy' },
];

const link = 'text-sm font-semibold text-ink-muted hover:text-ink underline underline-offset-4 decoration-line/50';

const FlashcardsModal: React.FC<FlashcardsModalProps> = ({ subjectId, topic, topicId, startReview, onClose, onDueChange }) => {
  const [view, setView] = useState<View>(startReview ? { name: 'review' } : { name: 'home' });
  const [decks, setDecks] = useState<FlashcardDeck[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDecks = useCallback(() => {
    api.flashcardDecks(subjectId)
      .then((list) => {
        setDecks(list);
        onDueChange?.(list.reduce((sum, d) => sum + d.dueCount, 0));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load your flashcards.'));
  }, [subjectId, onDueChange]);

  useEffect(() => { loadDecks(); }, [loadDecks]);

  const back = () => { setError(null); loadDecks(); setView({ name: 'home' }); };
  const totalDue = decks?.reduce((sum, d) => sum + d.dueCount, 0) ?? 0;

  const openDeck = async (id: string) => {
    setError(null);
    try {
      setView({ name: 'deck', deck: await api.flashcardDeck(id) });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that deck.');
    }
  };

  const title = view.name === 'home' ? 'Flashcards' : view.name === 'create' ? 'New flashcards' : view.name === 'review' ? 'Review' : view.deck.deck.title;

  return createPortal(
    <Modal title={title} onClose={onClose} size="lg">
      <div className="space-y-group">
        {view.name !== 'home' && (
          <button type="button" className={`${link} inline-flex items-center gap-2`} onClick={back}>
            <ArrowLeft className="w-4 h-4" /> All decks
          </button>
        )}
        {error && <Alert tone="error">{error}</Alert>}

        {view.name === 'home' && (
          <Home decks={decks} totalDue={totalDue} onNew={() => setView({ name: 'create' })}
            onReview={() => setView({ name: 'review' })} onOpen={openDeck} />
        )}
        {view.name === 'create' && (
          <Create subjectId={subjectId} topic={topic} topicId={topicId}
            onCreated={(deck) => { loadDecks(); setView({ name: 'deck', deck }); }} />
        )}
        {view.name === 'deck' && (
          <DeckDetail view={view.deck} onReview={() => setView({ name: 'review', deckId: view.deck.deck.id })}
            onDelete={async () => {
              try { await api.deleteFlashcardDeck(view.deck.deck.id); back(); }
              catch (err) { setError(err instanceof Error ? err.message : 'Could not delete the deck.'); }
            }} />
        )}
        {view.name === 'review' && <Review subjectId={subjectId} deckId={view.deckId} onDone={back} />}
      </div>
    </Modal>,
    document.body,
  );
};

const Home: React.FC<{
  decks: FlashcardDeck[] | null; totalDue: number; onNew: () => void; onReview: () => void; onOpen: (id: string) => void;
}> = ({ decks, totalDue, onNew, onReview, onOpen }) => {
  if (!decks) return <Spinner label="Loading your decks…" />;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {totalDue > 0 && <Button onClick={onReview}>Review {totalDue} due</Button>}
        <Button variant={totalDue > 0 ? 'secondary' : 'primary'} onClick={onNew}>New flashcards</Button>
      </div>
      {decks.length === 0 ? (
        <p className="text-ink-muted">Make cards from a topic or your own notes. They come back for review just before you would forget them.</p>
      ) : (
        <ul className="space-y-stack">
          {decks.map((d) => (
            <li key={d.id}>
              <button type="button" onClick={() => onOpen(d.id)} className="w-full text-left rounded-ctl border-ui border-line/30 hover:border-line/70 px-5 py-4 transition-colors">
                <p className="font-medium">{d.title}</p>
                <p className="text-sm text-ink-muted">{d.cardCount} cards{d.dueCount > 0 ? ` · ${d.dueCount} due` : ''}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

const Create: React.FC<{
  subjectId: string; topic: string; topicId: string | null; onCreated: (deck: FlashcardDeckView) => void;
}> = ({ subjectId, topic, topicId, onCreated }) => {
  const [useNotes, setUseNotes] = useState(!topic.trim());
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    setNotes((await file.text()).slice(0, 20000));
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onCreated(await api.createFlashcards(subjectId, useNotes ? { notes, topic } : { topic, topicId }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not make flashcards.');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-group">
      {useNotes ? (
        <div className="space-y-stack">
          <Textarea aria-label="Your notes" rows={8} placeholder="Paste your notes here" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <label className={`${link} cursor-pointer`}>
            Or open a .txt or .md file
            <input type="file" accept=".txt,.md,text/plain,text/markdown" className="sr-only" onChange={(e) => loadFile(e.target.files?.[0])} />
          </label>
        </div>
      ) : (
        <p>From your course material on <span className="font-medium">{topic}</span>.</p>
      )}
      {topic.trim() && (
        <button type="button" className={link} onClick={() => setUseNotes((v) => !v)}>
          {useNotes ? `Use course material on ${topic} instead` : 'Use my own notes instead'}
        </button>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      {busy && <Spinner label="Writing your cards…" />}
      <Button onClick={submit} disabled={busy || (useNotes && !notes.trim())}>Make flashcards</Button>
    </div>
  );
};

const DeckDetail: React.FC<{ view: FlashcardDeckView; onReview: () => void; onDelete: () => void }> = ({ view, onReview, onDelete }) => (
  <>
    {view.deck.summary && <p className="text-ink-muted leading-relaxed">{view.deck.summary}</p>}
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <Button onClick={onReview} disabled={view.deck.dueCount === 0}>{view.deck.dueCount > 0 ? `Review ${view.deck.dueCount} due` : 'Nothing due yet'}</Button>
      <button type="button" className={link} onClick={onDelete}>Delete deck</button>
    </div>
    <ul className="space-y-group">
      {view.cards.map((c) => (
        <li key={c.id}>
          <p className="font-medium">{c.front}</p>
          <p className="text-ink-muted">{c.back}</p>
        </li>
      ))}
    </ul>
  </>
);

const Review: React.FC<{ subjectId: string; deckId?: string; onDone: () => void }> = ({ subjectId, deckId, onDone }) => {
  const [queue, setQueue] = useState<Flashcard[] | null>(null);
  const [reviewed, setReviewed] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.dueFlashcards(subjectId, deckId).then((r) => setQueue(r.cards))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load cards.'));
  }, [subjectId, deckId]);

  const grade = async (g: FlashcardGrade) => {
    if (!queue) return;
    const card = queue[0];
    try {
      await api.reviewFlashcard(card.id, g);
      // A missed card comes back at the end of this session; the rest leave the queue.
      setQueue((q) => (q ? (g === 'again' ? [...q.slice(1), card] : q.slice(1)) : q));
      if (g !== 'again') setReviewed((n) => n + 1);
      setFlipped(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that answer.');
    }
  };

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!queue) return <Spinner label="Getting your cards…" />;
  if (queue.length === 0) {
    return (
      <div className="space-y-group">
        <p className="font-display text-2xl font-semibold">{reviewed > 0 ? 'All done for now' : 'Nothing due'}</p>
        <p className="text-ink-muted">{reviewed > 0 ? `You reviewed ${reviewed} ${reviewed === 1 ? 'card' : 'cards'}. They will come back when it is time.` : 'Come back later, your cards are not due yet.'}</p>
        <Button onClick={onDone}>Back to decks</Button>
      </div>
    );
  }

  const card = queue[0];
  return (
    <div className="space-y-group">
      <p className="text-sm text-ink-subtle">{card.deckTitle} · {queue.length} left</p>
      <div className="min-h-40 flex flex-col justify-center space-y-group">
        <p className="font-display text-2xl font-semibold leading-snug">{card.front}</p>
        {flipped && <p className="text-lg text-ink-muted leading-relaxed">{card.back}</p>}
      </div>
      {flipped ? (
        <div className="flex flex-wrap gap-3" role="group" aria-label="How well did you remember?">
          {GRADES.map((g) => <Button key={g.grade} variant="secondary" onClick={() => grade(g.grade)}>{g.label}</Button>)}
        </div>
      ) : (
        <Button onClick={() => setFlipped(true)}>Show answer</Button>
      )}
    </div>
  );
};

export default FlashcardsModal;
