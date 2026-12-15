import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Markdown from 'react-markdown';
import { ArrowUp, RotateCcw, Sparkles, X } from 'lucide-react';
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
  text: 'Hey! I’m **CHOTU**. Ask me to explain lab code, summarize any syllabus unit, or quiz you for viva using your group’s saved notes.',
};

const QUICK_PROMPTS = [
  'Summarize pinned exam topics',
  '5 viva questions from Lab Vault',
  'Explain our sorting lab code',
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
      const msg = err instanceof Error ? err.message : 'Request failed.';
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
            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            aria-label="CHOTU Study Assistant"
            className="fixed right-0 top-0 bottom-0 z-50 w-[min(100vw,440px)] bg-[var(--bg-surface)] border-l border-[var(--border-strong)] flex flex-col shadow-2xl"
          >
            {/* Clean Conversational Header */}
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-[#161A1E] text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-white text-[#161A1E] flex items-center justify-center shadow-sm">
                  <Sparkles size={16} />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base tracking-tight text-white leading-none">
                    CHOTU
                  </h2>
                  <p className="text-xs text-[#9ba3ae] mt-1">
                    Study Assistant
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMessages([INITIAL_MESSAGE])}
                  title="New chat"
                  aria-label="New chat"
                  className="p-2 rounded-full hover:bg-white/10 text-[#9ba3ae] hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close CHOTU"
                  className="p-2 rounded-full hover:bg-white/10 text-[#9ba3ae] hover:text-white transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {focusedItem && (
              <div className="px-5 py-2 bg-[#FF4F00]/10 border-b border-[#FF4F00]/25 flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-[var(--text-primary)]">
                  Focused on <strong>{focusedItem.title}</strong>
                </span>
                <button
                  type="button"
                  onClick={onClearFocus}
                  className="text-[#FF4F00] font-medium hover:underline shrink-0 cursor-pointer"
                >
                  All notes
                </button>
              </div>
            )}

            {/* Editorial Chat Stream (no generic square boxes) */}
            <div ref={listRef} className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {messages.map((m) =>
                m.role === 'user' ? (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[84%] px-4 py-2.5 rounded-2xl rounded-br-xs bg-[#FF4F00] text-white text-sm leading-relaxed shadow-sm">
                      {m.text}
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="pl-3.5 border-l-2 border-[var(--border-strong)] space-y-1">
                    <div className="text-[11px] font-semibold tracking-wide text-[var(--text-primary)]">
                      CHOTU
                    </div>
                    <div className="text-sm leading-relaxed text-[var(--text-primary)] space-y-2 [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_code]:font-mono [&_code]:text-xs [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:bg-[var(--bg-elevated)] [&_pre]:p-3 [&_pre]:rounded-xl [&_pre]:bg-[#0d1117] [&_pre]:text-slate-100 [&_pre]:overflow-x-auto [&_pre]:text-xs">
                      <Markdown>{m.text}</Markdown>
                    </div>
                  </div>
                )
              )}
              {loading && (
                <div className="pl-3.5 border-l-2 border-[#FF4F00] flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF4F00] animate-ping" />
                  Ruk sochne de...
                </div>
              )}
            </div>

            {/* Smooth Pill Prompts */}
            <div className="px-5 py-2.5 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => sendQuestion(qp)}
                  className="text-xs px-3 py-1.5 rounded-full bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>

            {/* Floating Pill Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion(input);
              }}
              className="p-4 pt-2"
            >
              <div className="flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-strong)] focus-within:border-[var(--text-primary)] transition-colors">
                <input
                  type="text"
                  autoFocus
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask CHOTU anything..."
                  className="flex-1 bg-transparent text-sm focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  aria-label="Send message"
                  className="w-8 h-8 rounded-full bg-[#161A1E] text-white hover:bg-[#FF4F00] border border-white/20 disabled:opacity-35 flex items-center justify-center transition-all cursor-pointer shrink-0"
                >
                  <ArrowUp size={16} strokeWidth={2.5} />
                </button>
              </div>
            </form>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
