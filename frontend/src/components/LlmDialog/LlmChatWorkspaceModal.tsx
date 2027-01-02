import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Send,
  Loader,
  X,
  Plus,
  ClipboardList,
  Target,
  BarChart2,
  BookOpen,
  Lightbulb,
  PenLine
} from 'lucide-react';
import type { Message, Conversation } from '../../types';
import { InteractiveContentRenderer } from './InteractiveContentRenderer';
import { withoutPageContext } from './pageContext';
import { useData } from '../../context';

interface LlmChatWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  startLlmConversation: (title: string) => Promise<Conversation>;
  sendConversationMessage: (conversationId: string, content: string) => Promise<void>;
  isWaiting: boolean;
  setIsWaiting: (waiting: boolean) => void;
  optimisticMessage: Message | null;
  setOptimisticMessage: (msg: Message | null) => void;
  error: string | null;
  setError: (error: string | null) => void;
}

export const LlmChatWorkspaceModal: React.FC<LlmChatWorkspaceModalProps> = ({
  isOpen,
  onClose,
  conversations: allConversations,
  activeConversationId,
  setActiveConversationId,
  startLlmConversation,
  sendConversationMessage,
  isWaiting,
  setIsWaiting,
  optimisticMessage,
  setOptimisticMessage,
  error,
  setError
}) => {
  const [draft, setDraft] = useState('');
  const { streamingReply } = useData();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const conversations = useMemo(
    () => allConversations.filter((c) => c.scope === 'llm'),
    [allConversations]
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [activeConversationId, conversations]
  );

  // Suggested prompt ideas depending on syllabus contexts
  const suggestedPrompts: { text: string; label: string; icon: React.ElementType }[] = [
    { text: 'Briefly summarize the subject syllabus', label: 'Summary', icon: ClipboardList },
    { text: 'Detail the main learning objectives', label: 'Objectives', icon: Target },
    { text: 'Explain the internal & external exam scheme', label: 'Exam Pattern', icon: BarChart2 },
    { text: 'List recommended books & reference resources', label: 'Reference Books', icon: BookOpen },
    { text: 'Generate a 5-week study plan for this subject', label: 'Study Plan', icon: Lightbulb },
    { text: 'Create 3 sample practice questions with answers', label: 'Practice Quiz', icon: PenLine }
  ];

  // Combine real messages and optimistic user messages
  const displayMessages = useMemo(() => {
    const realMessages = activeConversation?.messages ?? [];
    let list: Message[] = realMessages;
    if (
      optimisticMessage &&
      !realMessages.some((m) => withoutPageContext(m.content) === optimisticMessage.content && m.senderType === 'user')
    ) {
      list = [...realMessages, optimisticMessage];
    }
    if (streamingReply?.text && streamingReply.conversationId === activeConversation?.id) {
      list = [...list, {
        id: 'streaming',
        conversationId: streamingReply.conversationId,
        senderId: undefined,
        senderName: 'AI',
        senderType: 'llm',
        content: streamingReply.text,
        createdAt: new Date(),
      }];
    }
    return list;
  }, [activeConversation, optimisticMessage, streamingReply]);

  // Clear optimistic message once it saves in context
  useEffect(() => {
    if (
      optimisticMessage &&
      activeConversation?.messages.some((m) => withoutPageContext(m.content) === optimisticMessage.content && m.senderType === 'user')
    ) {
      setOptimisticMessage(null);
    }
  }, [activeConversation, optimisticMessage, setOptimisticMessage]);

  // Auto-scroll when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [displayMessages, isWaiting]);

  // Focus textarea when conversation changes
  useEffect(() => {
    if (isOpen) {
      textareaRef.current?.focus();
    }
  }, [isOpen, activeConversationId]);

  if (!isOpen) return null;

  const handleSend = async (textToSend: string) => {
    if (!textToSend.trim() || isWaiting) return;

    setError(null);
    setDraft('');
    const content = textToSend.trim();

    // Show message optimistically
    setOptimisticMessage({
      id: 'optimistic-' + Date.now(),
      conversationId: activeConversationId ?? '',
      senderId: undefined,
      senderName: 'You',
      senderType: 'user',
      content,
      createdAt: new Date()
    });

    setIsWaiting(true);
    try {
      let targetConv = activeConversation;
      if (!targetConv) {
        // Create new conversation titled with first message slice
        const title = content.length > 30 ? content.slice(0, 30) + '...' : content;
        targetConv = await startLlmConversation(title);
        setActiveConversationId(targetConv.id);
      }
      await sendConversationMessage(targetConv.id, content);
    } catch (e) {
      console.error('Failed to send LLM message', e);
      setOptimisticMessage(null);
      setError(e instanceof Error ? e.message : 'An error occurred');
    } finally {
      setIsWaiting(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSend(draft);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend(draft);
    }
  };

  const startNewChat = () => {
    setActiveConversationId(null);
    setOptimisticMessage(null);
    setDraft('');
  };

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 animate-fade-in" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI assistant"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[85vh] bg-surface rounded-card border-ui border-line shadow-pop flex overflow-hidden"
      >
        {/* Past chats */}
        <aside className="hidden md:flex w-64 border-r-ui border-line/40 flex-col shrink-0">
          <div className="px-5 pt-6 pb-3 flex items-center justify-between">
            <span className="font-display font-semibold">Chats</span>
            <button onClick={startNewChat} className="p-1.5 rounded-ctl text-ink-muted hover:bg-surface-muted hover:text-ink" aria-label="New chat">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
            {conversations.length === 0 ? (
              <p className="px-2 py-3 text-sm text-ink-subtle">No chats yet.</p>
            ) : (
              conversations.map((conv) => (
                <button
                  key={conv.id}
                  onClick={() => { setActiveConversationId(conv.id); setOptimisticMessage(null); }}
                  className={`w-full text-left px-3 py-2.5 rounded-ctl text-sm truncate ${
                    conv.id === activeConversationId ? 'bg-surface-muted font-medium text-ink' : 'text-ink-muted hover:bg-surface-muted'
                  }`}
                >
                  {conv.title || 'Untitled chat'}
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Conversation */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="px-8 pt-6 pb-3 flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-semibold truncate">
              {activeConversation ? activeConversation.title : 'Ask anything about this subject'}
            </h2>
            <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-ctl text-ink-muted hover:bg-surface-muted">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-8 py-4">
            {displayMessages.length === 0 ? (
              <div className="max-w-md mx-auto pt-10 space-y-stack">
                <p className="text-ink-muted mb-group">Try one of these, or type your own question below.</p>
                {suggestedPrompts.slice(0, 4).map((p, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(p.text)}
                    className="w-full text-left px-4 py-3 rounded-ctl border-ui border-line/30 hover:border-line/70 transition-colors"
                  >
                    <span className="font-medium block">{p.label}</span>
                    <span className="text-sm text-ink-muted line-clamp-1">{p.text}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="max-w-2xl mx-auto space-y-group">
                {displayMessages.map((message) => {
                  const isLlm = message.senderType === 'llm';
                  return (
                    <div key={message.id} className={isLlm ? '' : 'flex justify-end'}>
                      {isLlm ? (
                        <InteractiveContentRenderer content={message.content} />
                      ) : (
                        <p className="max-w-[85%] bg-surface-muted rounded-card px-4 py-3 whitespace-pre-wrap">{withoutPageContext(message.content)}</p>
                      )}
                    </div>
                  );
                })}
                {isWaiting && !(streamingReply?.text) && (
                  <p className="text-ink-muted flex items-center gap-2"><Loader className="w-4 h-4 animate-spin" /> Thinking…</p>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <div className="px-8 pb-6 pt-3">
            {error && (
              <div className="max-w-2xl mx-auto mb-3 flex items-center justify-between gap-3 text-sm text-danger">
                <span>{error}</span>
                <button onClick={() => setError(null)} aria-label="Dismiss" className="p-1"><X className="w-4 h-4" /></button>
              </div>
            )}
            <form onSubmit={onSubmit} className="max-w-2xl mx-auto flex gap-3 items-end">
              <textarea
                ref={textareaRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a question…"
                disabled={isWaiting}
                rows={2}
                className="flex-1 px-4 py-3 bg-surface border-ui border-line/60 focus:border-line rounded-ctl outline-none resize-none max-h-32"
              />
              <button
                type="submit"
                disabled={isWaiting || !draft.trim()}
                aria-label="Send"
                className="h-11 w-11 shrink-0 rounded-ctl bg-accent text-black flex items-center justify-center disabled:opacity-50"
              >
                {isWaiting ? <Loader className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
