import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Search, Sparkles, X } from 'lucide-react';
import type { Subject, VaultItem } from '../types';
import { aiSemanticSearch, localSmartSearch, type SearchMatch } from '../services/ai';

interface CommandSearchModalProps {
  open: boolean;
  items: VaultItem[];
  subjects: Subject[];
  geminiKey: string;
  onClose: () => void;
  onSelectItem: (item: VaultItem) => void;
}

export function CommandSearchModal({
  open,
  items,
  subjects,
  geminiKey,
  onClose,
  onSelectItem,
}: CommandSearchModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [aiResults, setAiResults] = useState<SearchMatch[] | null>(null);
  const [aiSearching, setAiSearching] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const localResults = useMemo(
    () => localSmartSearch(query, items, subjects),
    [query, items, subjects]
  );

  const results = aiResults ?? localResults;

  const handleAISearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setAiSearching(true);
    const aiMatches = await aiSemanticSearch(geminiKey, query, items, subjects);
    setAiResults(aiMatches);
    setAiSearching(false);
  };

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="search-palette-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: -12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-[min(94vw,640px)] telemetry-panel telemetry-reticle shadow-2xl overflow-hidden"
      >
        <h1 id="search-palette-title" className="sr-only">
          Search Syllabus, Notes, Code, and Labs
        </h1>
        <form
          onSubmit={handleAISearch}
          className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)]"
        >
          <Search size={18} className="text-[var(--text-muted)] shrink-0" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setAiResults(null);
            }}
            placeholder="Search topics, code, labs, or ask e.g. 'O(n log n) sorting lab'..."
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          {geminiKey && (
            <button
              type="submit"
              disabled={aiSearching || !query.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs font-semibold bg-[#FF4F00] text-white hover:bg-[#e04600] disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Sparkles size={13} />
              {aiSearching ? 'THINKING...' : 'AI_SEARCH'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </form>

        <div className="max-h-[60dvh] overflow-y-auto p-2 space-y-1">
          {results.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
              No matching topics found. Try different keywords or press{' '}
              <span className="font-mono font-semibold text-[#FF4F00]">AI_SEARCH</span>.
            </div>
          ) : (
            results.map(({ item, reason }) => {
              const sub = subjectMap.get(item.subjectId);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectItem(item);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 p-3 hover:bg-[var(--bg-elevated)] transition-colors text-left cursor-pointer group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--text-secondary)] mb-0.5">
                      <span className="uppercase font-bold tracking-wider text-[#FF4F00]">
                        {item.type}
                      </span>
                      {sub && <span>• {sub.code}</span>}
                      <span>• {item.unit}</span>
                    </div>
                    <div className="font-semibold text-sm truncate">{item.title}</div>
                    <div className="text-xs text-[var(--text-muted)] truncate">{reason}</div>
                  </div>
                  <ArrowRight
                    size={15}
                    className="text-[var(--text-muted)] group-hover:text-[var(--text-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
                  />
                </button>
              );
            })
          )}
        </div>
      </motion.div>
    </dialog>
  );
}
