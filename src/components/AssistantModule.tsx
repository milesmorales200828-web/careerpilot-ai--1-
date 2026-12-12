import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, Send, Trash2 } from 'lucide-react';
import { postJson } from '../lib/api';
import type { ChatMessage, JobRoleGuidance, UserProfile } from '../types/career';
import { FormattedChatContent } from './FormattedChatContent';

interface AssistantModuleProps {
  profile: UserProfile;
  savedJobs: JobRoleGuidance[];
  messages: ChatMessage[];
  onSendMessage: (userMsg: ChatMessage, assistantMsg: ChatMessage) => Promise<void>;
  onClearChat: () => Promise<void>;
}

const STARTER_PROMPTS = [
  'Which job is best for my qualification?',
  'What should I learn next?',
  'How can I become a Data Analyst?',
  'Which skills are trending right now?',
  'How should I prepare for interviews?',
];

export function AssistantModule({
  profile,
  savedJobs,
  messages,
  onSendMessage,
  onClearChat,
}: AssistantModuleProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages, sending]);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void askAssistant(input);
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col h-[calc(100vh-8.5rem)] min-h-[520px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] overflow-hidden">
      {/* Assistant Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/src/assets/images/career_mentor_emblem_1796996979759.jpg"
            alt="CareerPilot AI advisor"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
              AI Career Assistant
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Context-aware guidance using {profile.fullName || 'your'}&apos;s education, {profile.skills.length} skills, and saved goals.
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => void onClearChat()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-slate-500 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Messages Feed */}
      <div ref={feedRef} className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-5 py-6">
            <div className="space-y-2 max-w-md">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Ask Anything About Your Career Path
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Your saved profile, assessed skills, and career interests are automatically included so every answer is tailored to your background.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-xl">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void askAssistant(prompt)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-300 transition-colors"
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
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                  msg.role === 'user'
                    ? 'bg-violet-600 text-white'
                    : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B19] text-slate-800 dark:text-slate-200'
                }`}
              >
                <FormattedChatContent content={msg.content} isUser={msg.role === 'user'} />
                {msg.sources && msg.sources.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2.5">
                    {msg.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-violet-600 dark:text-violet-400 hover:underline"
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
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B19] text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-500" />
              <span>Analyzing your profile context...</span>
            </div>
          </div>
        )}

        {error && (
          <div className="px-4 py-2.5 rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about roles, next skills to learn, trending tools, or interview prep..."
          maxLength={2000}
          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-medium transition-colors shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
