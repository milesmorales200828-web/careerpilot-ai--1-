
import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Compass,
  ExternalLink,
  Loader2,
  Maximize2,
  MessageSquare,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { postJson } from '../lib/api';
import type { ChatMessage, JobRoleGuidance, UserProfile } from '../types/career';
import { FormattedChatContent } from './FormattedChatContent';

interface FloatingAiChatboxProps {
  profile: UserProfile;
  savedJobs: JobRoleGuidance[];
  messages: ChatMessage[];
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  onSendMessage: (userMsg: ChatMessage, assistantMsg: ChatMessage) => Promise<void>;
  onClearChat: () => Promise<void>;
  onExpandToFullView: () => void;
}

const QUICK_PROMPTS = [
  'Which job is best for my qualification?',
  'What should I learn next?',
  'How can I prepare for interviews?',
];

export function FloatingAiChatbox({
  profile,
  savedJobs,
  messages,
  isOpen,
  onToggleOpen,
  pendingPrompt,
  onClearPendingPrompt,
  onSendMessage,
  onClearChat,
  onExpandToFullView,
}: FloatingAiChatboxProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const askAssistant = async (question: string) => {
    const clean = question.trim();
    if (!clean || sending) return;

    setInput('');
    setSending(true);
    setError(null);

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: clean,
    };

    try {
      const data = await postJson<{
        reply?: string;
        sources?: { title: string; url: string }[];
        error?: string;
      }>('/api/ai/chat', {
        message: clean,
        profile,
        savedJobs: savedJobs.map((j) => ({ jobTitle: j.jobTitle })),
        history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
      });

      if (!data.reply) {
        throw new Error(data.error || 'Failed to reach Career Assistant.');
      }

      const assistantMsg: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        sources: data.sources || [],
      };

      await onSendMessage(userMsg, assistantMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to get a response.');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (isOpen && pendingPrompt) {
      const prompt = pendingPrompt;
      onClearPendingPrompt();
      void askAssistant(prompt);
    }
  }, [isOpen, pendingPrompt]);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void askAssistant(input);
  };

  // Robot-shaped floating chatbot launcher
  if (!isOpen) {
    return (
      <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
        <button
          type="button"
          onClick={() => onToggleOpen(true)}
          className="group relative flex items-center justify-center w-[76px] h-[76px] rounded-[26px] bg-gradient-to-br from-cyan-400 via-blue-500 to-indigo-700 hover:from-cyan-300 hover:via-blue-400 hover:to-indigo-600 text-white shadow-xl shadow-blue-600/40 hover:shadow-blue-500/60 hover:scale-105 active:scale-95 transition-all duration-300 border border-white/25"
          aria-label="Open AI Career Chatbox"
          title="Chat with CareerPilot AI"
        >
          <>
            <Bot className="w-12 h-12 transition-transform duration-300 group-hover:-translate-y-0.5" strokeWidth={1.8} />
            <span className="absolute left-1/2 top-[37px] -translate-x-1/2 flex h-[17px] w-[17px] items-center justify-center rounded-full bg-white text-blue-700 shadow-sm ring-1 ring-blue-200">
              <Compass className="h-[13px] w-[13px]" strokeWidth={2.4} />
            </span>
          </>

          {/* Online status indicator */}
          <span className="absolute w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white dark:border-slate-900 bottom-1 right-1" />
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed bottom-3 right-3 left-3 sm:left-auto sm:bottom-6 sm:right-6 sm:w-[410px] h-[540px] max-h-[80vh] z-50 flex flex-col rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0D1326] shadow-2xl shadow-slate-950/40 overflow-hidden"
      role="dialog"
      aria-label="AI Career Chatbox"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0A0F22] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-blue-500 to-indigo-700 text-white shadow-md shadow-blue-500/20 ring-1 ring-white/20">
            <Compass className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <div className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
              AI Career Chatbox
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Tailored to {profile.fullName || 'your profile'} · {profile.skills.length} skills
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => void onClearChat()}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
              title="Clear chat"
              aria-label="Clear chat"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onExpandToFullView}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            title="Expand to full Career Assistant"
            aria-label="Expand chatbox"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            title="Minimize chatbox"
            aria-label="Minimize chatbox"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-center items-center text-center space-y-4 px-2">
            <div className="space-y-1.5">
              <div className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Ask CareerPilot AI Anything
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Get instant advice on job matches, skill gaps, roadmaps, and interview preparation using your profile.
              </p>
            </div>
            <div className="flex flex-col w-full gap-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void askAssistant(prompt)}
                  className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-300 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm space-y-2 ${
                  msg.role === 'user'
                    ? 'bg-violet-600 text-white'
                    : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B19] text-slate-800 dark:text-slate-200'
                }`}
              >
                <FormattedChatContent content={msg.content} isUser={msg.role === 'user'} />
                {msg.sources && msg.sources.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                    {msg.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-violet-600 dark:text-violet-400 hover:underline"
                      >
                        <span>{src.title}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B19] text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-500" />
              <span>Thinking with your profile...</span>
            </div>
          </div>
        )}

        {error && (
          <div className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about jobs, skills, or roadmaps..."
          maxLength={2000}
          className="flex-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="inline-flex items-center justify-center p-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white transition-colors shrink-0"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
