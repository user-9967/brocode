import { useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, Sparkles } from 'lucide-react';
import type { Subject } from '../types';
import {
  getRankedSubjectSuggestions,
  type SubjectSuggestion,
} from '../constants/subjectSuggestions';

interface SubjectNameInputProps {
  value: string;
  vaultSubjects: Subject[];
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
  compact?: boolean;
  onChange: (nextValue: string) => void;
  onSelectSuggestion: (suggestion: SubjectSuggestion) => void;
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-[#FF4F00]/20 text-[#FF4F00] font-bold px-0.5">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

const SOURCE_BADGE: Record<
  SubjectSuggestion['source'],
  { label: string; cls: string }
> = {
  vault: {
    label: 'VAULT',
    cls: 'border-[#35D07F]/45 bg-[#35D07F]/12 text-[#35D07F]',
  },
  recent: {
    label: 'RECENT',
    cls: 'border-[#FF4F00]/45 bg-[#FF4F00]/12 text-[#FF4F00]',
  },
  recommended: {
    label: 'SUGGESTED',
    cls: 'border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]',
  },
};

export function SubjectNameInput({
  value,
  vaultSubjects,
  placeholder = 'Type or pick a subject name...',
  required = false,
  autoFocus = false,
  compact = false,
  onChange,
  onSelectSuggestion,
}: SubjectNameInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(
    () => getRankedSubjectSuggestions(value, vaultSubjects),
    [value, vaultSubjects]
  );

  const clampedIdx =
    suggestions.length > 0 ? Math.min(activeIdx, suggestions.length - 1) : 0;

  const hasExactMatch = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return true;
    return suggestions.some((s) => s.name.toLowerCase() === q);
  }, [value, suggestions]);

  const handleSelect = (item: SubjectSuggestion) => {
    onSelectSuggestion(item);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (!open || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' && suggestions[clampedIdx]) {
      e.preventDefault();
      handleSelect(suggestions[clampedIdx]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus-within:border-[#FF4F00]">
        <Sparkles
          size={13}
          className="ml-2.5 text-[#FF4F00] shrink-0 opacity-85"
        />
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          required={required}
          autoFocus={autoFocus}
          value={value}
          onFocus={() => {
            setOpen(true);
            setActiveIdx(0);
          }}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 120);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActiveIdx(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full bg-transparent px-2.5 focus:outline-none ${
            compact ? 'py-2 text-xs font-mono' : 'py-2 text-sm'
          }`}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle subject suggestions"
          onMouseDown={(e) => {
            e.preventDefault();
            setOpen((prev) => !prev);
          }}
          className="px-2 py-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
        >
          <ChevronDown
            size={14}
            className={`transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {open && (suggestions.length > 0 || !hasExactMatch) && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1 z-30 max-h-56 overflow-y-auto border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl divide-y divide-[var(--border-subtle)]"
        >
          {suggestions.map((item, idx) => {
            const active = idx === clampedIdx;
            const badge = SOURCE_BADGE[item.source];
            return (
              <button
                key={`${item.source}-${item.code}-${item.name}`}
                type="button"
                role="option"
                aria-selected={active}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(item);
                }}
                className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  active ? 'bg-[var(--bg-elevated)]' : 'hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {item.color && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                    )}
                    <span className="text-xs font-semibold truncate text-[var(--text-primary)]">
                      <HighlightMatch text={item.name} query={value} />
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
                    {item.code} • {item.semester} • {item.credits} Credits
                  </div>
                </div>
                <span
                  className={`font-mono text-[9px] font-bold px-1.5 py-0.5 border shrink-0 ${badge.cls}`}
                >
                  {badge.label}
                </span>
              </button>
            );
          })}

          {!hasExactMatch && value.trim().length >= 2 && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setOpen(false);
              }}
              className="w-full px-3 py-2 text-left flex items-center gap-2 text-xs text-[#FF4F00] bg-[#FF4F00]/8 hover:bg-[#FF4F00]/15 font-mono cursor-pointer"
            >
              <Plus size={12} />
              <span className="truncate">
                Use custom name: &ldquo;{value.trim()}&rdquo;
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
