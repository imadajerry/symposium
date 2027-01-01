import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader, Send, Maximize2, ClipboardList, BarChart2, X } from 'lucide-react';
import { useData } from '../../context';
import type { Message } from '../../types';
import { InteractiveContentRenderer } from './InteractiveContentRenderer';
import { withoutPageContext } from './pageContext';
import { LlmChatWorkspaceModal } from './LlmChatWorkspaceModal';

interface LlmDialogProps {
  pageContext?: string;
  onClose?: () => void;
  /** Fill the parent's height (right-hand dock) instead of rendering as a compact card. */
  docked?: boolean;
}

const LlmDialog: React.FC<LlmDialogProps> = ({ pageContext, onClose, docked = false }) => {
  const { conversations, startLlmConversation, sendConversationMessage, streamingReply } = useData();
  const [draft, setDraft] = useState('');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isWaiting, setIsWaiting] = useState(false);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);
  const [optimisticMessage, setOptimisticMessage] = useState<Message | null>(null);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const llmConversations = useMemo(
    () => conversations.filter((conversation) => conversation.scope === 'llm'),
    [conversations]
  );

  const activeConversation = useMemo(
    () => llmConversations.find((conversation) => conversation.id === activeConversationId) ?? null,
    [activeConversationId, llmConversations]
  );


  // Build the display messages: real messages + optimistic user message if pending
  const displayMessages = useMemo(() => {
    const realMessages = activeConversation?.messages ?? [];
    let list: Message[] = realMessages;
    if (optimisticMessage && !realMessages.some((m) => withoutPageContext(m.content) === optimisticMessage.content && m.senderType === 'user')) {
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

  // Clear optimistic message once the real conversation catches up
  useEffect(() => {
    if (optimisticMessage && activeConversation?.messages.some(
      (m) => withoutPageContext(m.content) === optimisticMessage.content && m.senderType === 'user'
    )) {
      setOptimisticMessage(null);
    }
  }, [activeConversation, optimisticMessage]);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [displayMessages, isWaiting]);

  const handleSend = async (contentToSend: string) => {
    if (!contentToSend.trim() || isWaiting) return;

    setError(null);
    const content = contentToSend.trim();
    setDraft('');

    // Show the user's message immediately (optimistic)
    setOptimisticMessage({
      id: 'optimistic-' + Date.now(),
      conversationId: activeConversationId ?? '',
      senderId: undefined,
      senderName: 'You',
      senderType: 'user',
      content,
      createdAt: new Date(),
    });

    setIsWaiting(true);
    try {
      const finalContent = pageContext
        ? `[System: User is currently viewing the ${pageContext} tab. Provide relevant context if applicable.]\n${content}`
        : content;

      const conversation = activeConversation ?? await startLlmConversation(content.slice(0, 30));
      setActiveConversationId(conversation.id);
      await sendConversationMessage(conversation.id, finalContent);
    } catch (e) {
      console.error(e);
      setOptimisticMessage(null);
      setError(e instanceof Error ? e.message : 'An error occurred');
    } finally {
      setIsWaiting(false);
    }
  };

  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    handleSend(draft);
  };

  const sidebarSuggestedPrompts: { text: string; label: string; icon: React.ElementType }[] = [
    { text: 'Explain syllabus', label: 'Explain syllabus', icon: ClipboardList },
    { text: 'Explain the exam pattern', label: 'Exam pattern', icon: BarChart2 }
  ];

  return (
    <div className={docked ? 'flex flex-col h-full min-h-0 p-4' : 'bg-surface border-ui border-line rounded-card p-4 flex flex-col'}>
      {/* Header bar with Maximize button */}
      <div className="flex items-center justify-between mb-4 pb-2">
        <h3 className="font-display font-semibold text-lg">
          Ask the AI
        </h3>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsWorkspaceOpen(true)}
            className="p-1.5 hover:bg-brand-50 text-brand-600 hover:text-brand-600 rounded-lg transition-colors"
            title="Open Workspace Modal"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-danger-soft text-ink-subtle hover:text-danger rounded-lg transition-colors"
              title="Close Assistant"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Message List */}
      <div className={docked ? 'flex-1 min-h-0 overflow-y-auto space-y-3 mb-3 text-sm pr-1' : 'max-h-56 overflow-y-auto space-y-3 mb-3 text-sm pr-1'}>
        {displayMessages.length ? (
          <>
            {displayMessages.map((message) => {
              const isLlm = message.senderType === 'llm';
              return (
                <div
                  key={message.id}
                  className={`p-3 rounded-xl border transition-all ${
                    isLlm 
                      ? 'bg-brand-50 border-line/50 text-ink' 
                      : 'bg-surface border-line text-ink ml-4'
                  }`}
                >
                  <p className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider mb-1">
                    {isLlm ? 'AI Assistant' : message.senderName ?? 'You'}
                  </p>
                  {isLlm ? (
                    <InteractiveContentRenderer content={message.content} />
                  ) : (
                    <p className="text-ink whitespace-pre-wrap leading-relaxed">
                      {withoutPageContext(message.content)}
                    </p>
                  )}
                </div>
              );
            })}
            {isWaiting && !(streamingReply?.text) && (
              <div className="bg-brand-50 border border-brand-500 rounded-xl p-3 flex items-center gap-2.5">
                <Loader className="w-3.5 h-3.5 animate-spin text-brand-600" />
                <p className="text-xs text-brand-600 font-semibold">AI is formulating answer...</p>
              </div>
            )}
            <div ref={messagesEndRef} />
          </>
        ) : (
          <div className="py-4 text-center space-y-2">
            <p className="text-xs text-ink-subtle">Ask a subject-related question to get started.</p>
            {/* Quick suggested chips */}
            <div className="flex justify-center gap-1.5">
              {sidebarSuggestedPrompts.map((p, idx) => {
                const Icon = p.icon;
                return (
                  <button
                    key={idx}
                    onClick={() => handleSend(p.text)}
                    className="px-2.5 py-1 rounded-full border border-line hover:border-brand-500 hover:bg-brand-50 text-[11px] font-medium text-ink-muted hover:text-brand-600 transition-all flex items-center gap-1"
                  >
                    <Icon className="w-3 h-3 text-brand-600" />
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-2 px-3 py-2 bg-danger-soft border border-danger/30 rounded-lg flex items-center justify-between text-xs text-danger">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="hover:text-danger">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Input bar */}
      <form onSubmit={handleFormSubmit} className="flex gap-2">
        <input
          className="flex-1 min-w-0 h-11 px-4 bg-surface border-ui border-line/60 focus:border-line rounded-ctl outline-none text-sm"
          placeholder="Ask the AI Tutor..."
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={isWaiting}
        />
        <button 
          type="submit" 
          className="h-11 w-11 shrink-0 rounded-ctl bg-accent text-black flex items-center justify-center disabled:opacity-50"
          title="Send to LLM" 
          disabled={isWaiting || !draft.trim()}
        >
          {isWaiting ? <Loader className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        </button>
      </form>

      {/* Expanded Workspace Modal */}
      <LlmChatWorkspaceModal
        isOpen={isWorkspaceOpen}
        onClose={() => setIsWorkspaceOpen(false)}
        conversations={conversations}
        activeConversationId={activeConversationId}
        setActiveConversationId={setActiveConversationId}
        startLlmConversation={startLlmConversation}
        sendConversationMessage={sendConversationMessage}
        isWaiting={isWaiting}
        setIsWaiting={setIsWaiting}
        optimisticMessage={optimisticMessage}
        setOptimisticMessage={setOptimisticMessage}
        error={error}
        setError={setError}
      />
    </div>
  );
};

export default LlmDialog;
