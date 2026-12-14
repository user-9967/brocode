import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Markdown from 'react-markdown';
import { Bot, RotateCcw, Send, Sparkles, X } from 'lucide-react';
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

const INITIAL_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hi! I am **BroCode AI**. Ask me to explain a lab code, summarize a syllabus unit, or quiz you for viva exams using your group’s saved notes.',
};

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
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading]);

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
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            aria-label="AI Study Assistant"
            className="fixed right-0 top-0 bottom-0 z-50 w-[min(100vw,440px)] telemetry-panel border-l border-[var(--border-strong)] flex flex-col shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 border border-[#35D07F]/40 bg-[#35D07F]/15 text-[#35D07F] flex items-center justify-center">
                  <Sparkles size={16} />
                </div>
                <div>
                  <h2 className="font-mono font-bold text-xs uppercase tracking-wider">
                    AI_STUDY_BUDDY
                  </h2>
                  <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                    {geminiKey ? 'GEMINI 3.5 FLASH-LITE (CUSTOM KEY)' : 'GEMINI 3.5 FLASH-LITE'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMessages([INITIAL_MESSAGE])}
                  title="Clear chat"
                  aria-label="Clear chat"
                  className="p-1.5 text-[var(--text-secondary)] hover:text-[#FF4F00] cursor-pointer"
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close AI assistant"
                  className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {focusedItem && (
              <div className="px-4 py-2 bg-[#FF4F00]/10 border-b border-[#FF4F00]/30 flex items-center justify-between gap-2 font-mono text-[11px]">
                <span className="truncate">
                  CONTEXT: <strong>{focusedItem.title}</strong>
                </span>
                <button
                  type="button"
                  onClick={onClearFocus}
                  className="text-[#FF4F00] hover:underline shrink-0 cursor-pointer"
                >
                  ALL_NOTES
                </button>
              </div>
            )}

            <div ref={listRef} className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] px-3.5 py-2.5 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#FF4F00] text-white'
                        : 'bg-[var(--bg-canvas)] border border-[var(--border-subtle)]'
                    }`}
                  >
                    {m.role === 'assistant' && (
                      <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#35D07F] mb-1">
                        <Bot size={11} /> BROCODE_AI
                      </div>
                    )}
                    <div className="space-y-1.5 [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_code]:font-mono [&_code]:text-xs [&_code]:px-1 [&_code]:bg-[var(--bg-elevated)] [&_pre]:p-2 [&_pre]:bg-[#0d1117] [&_pre]:overflow-x-auto [&_pre]:text-xs">
                      <Markdown>{m.text}</Markdown>
                    </div>
                  </div>
                </div>
              ))}
              {loading && (
                <div className="font-mono text-xs text-[#35D07F] animate-pulse px-2">
                  ANALYZING_VAULT...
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
                  className="font-mono text-[10px] px-2.5 py-1 bg-[var(--bg-canvas)] hover:border-[#FF4F00] border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors cursor-pointer"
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
                autoFocus
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about a topic, code, or lab..."
                className="flex-1 px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#FF4F00]"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="p-2.5 bg-[#FF4F00] text-white hover:bg-[#e04600] disabled:opacity-50 cursor-pointer"
              >
                <Send size={15} />
              </button>
            </form>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
