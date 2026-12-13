import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import type { Subject, VaultItem } from '../types';
import { askStudyAssistant } from '../services/ai';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface AIAssistantDrawerProps {
  open: boolean;
  items: VaultItem[];
  subjects: Subject[];
  focusedItem: VaultItem | null;
  geminiKey: string;
  onClose: () => void;
  onClearFocus: () => void;
}

const QUICK_PROMPTS = [
  'Summarize all pinned exam topics',
  'Generate 5 viva questions from our Lab Vault',
  'Explain the time complexity of our sorting lab',
];

export function AIAssistantDrawer({
  open,
  items,
  subjects,
  focusedItem,
  geminiKey,
  onClose,
  onClearFocus,
}: AIAssistantDrawerProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! I am **BroCode AI**. Ask me to explain a lab code, summarize a syllabus unit, or quiz you for viva exams using your group’s saved notes.',
    },
  ]);

  const sendQuestion = async (q: string) => {
    if (!q.trim() || loading) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: q.trim(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    try {
      const reply = await askStudyAssistant(
        geminiKey,
        q.trim(),
        items,
        subjects,
        focusedItem
      );
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: reply },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI request failed.';
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: `Error: ${msg}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="fixed right-0 top-0 bottom-0 z-50 w-[min(100vw,420px)] glass-panel border-l border-[var(--border-subtle)] flex flex-col shadow-2xl"
          >
            <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center">
                  <Sparkles size={17} />
                </div>
                <div>
                  <h2 className="font-bold text-sm">BroCode AI Study Buddy</h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {geminiKey ? 'Powered by Gemini 2.5 Flash' : 'Add Gemini Key in Settings'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI assistant"
                className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {focusedItem && (
              <div className="px-4 py-2 bg-indigo-500/10 border-b border-indigo-500/20 flex items-center justify-between gap-2 text-xs">
                <span className="truncate">
                  Context: <strong>{focusedItem.title}</strong>
                </span>
                <button
                  type="button"
                  onClick={onClearFocus}
                  className="text-indigo-400 hover:underline shrink-0 cursor-pointer"
                >
                  Use All Notes
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-indigo-600 text-white rounded-br-sm'
                        : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-bl-sm'
                    }`}
                  >
                    {m.role === 'assistant' && (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-400 mb-1">
                        <Bot size={12} /> AI Assistant
                      </div>
                    )}
                    {m.text}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="text-xs text-[var(--text-secondary)] animate-pulse px-2">
                  Analyzing your group vault...
                </div>
              )}
            </div>

            {/* Quick Prompts */}
            <div className="px-4 py-2 flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)]">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => sendQuestion(qp)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] hover:border-indigo-500/50 border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion(input);
              }}
              className="p-3 border-t border-[var(--border-subtle)] flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about a topic, code, or lab..."
                className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="p-2.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
              >
                <Send size={16} />
              </button>
            </form>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
