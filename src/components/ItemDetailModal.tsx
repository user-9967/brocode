import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import Markdown from 'react-markdown';
import {
  BookOpen,
  Check,
  Clock,
  Code2,
  Copy,
  Edit3,
  FileText,
  FlaskConical,
  Pin,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Subject, VaultItem } from '../types';
import { AuthorChip, CleanAvatarBadge } from './AvatarBadge';
import { ConfirmDialog } from './ConfirmDialog';

interface ItemDetailModalProps {
  item: VaultItem | null;
  subject?: Subject;
  onClose: () => void;
  onEdit: (item: VaultItem) => void;
  onDelete: (id: string) => void;
  onTogglePin: (id: string) => void;
  onAskAI: (item: VaultItem) => void;
}

export function ItemDetailModal({
  item,
  subject,
  onClose,
  onEdit,
  onDelete,
  onTogglePin,
  onAskAI,
}: ItemDetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (item && !dialog.open) {
      dialog.showModal();
    } else if (!item && dialog.open) {
      dialog.close();
    }
  }, [item]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore
    }
  };

  const typeMeta = {
    syllabus: { label: 'Syllabus', Icon: BookOpen, badge: 'bg-cyan-500/15 text-cyan-400' },
    note: { label: 'Note', Icon: FileText, badge: 'bg-indigo-500/15 text-indigo-400' },
    code: { label: 'Code Snippet', Icon: Code2, badge: 'bg-emerald-500/15 text-emerald-400' },
    lab: { label: 'Lab Experiment', Icon: FlaskConical, badge: 'bg-amber-500/15 text-amber-400' },
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="detail-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      {item && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          className="w-[min(95vw,820px)] max-h-[88dvh] flex flex-col rounded-2xl glass-panel shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="p-5 sm:p-6 border-b border-[var(--border-subtle)] flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    typeMeta[item.type].badge
                  }`}
                >
                  {(() => {
                    const Icon = typeMeta[item.type].Icon;
                    return <Icon size={12} />;
                  })()}
                  {typeMeta[item.type].label}
                </span>
                {subject && (
                  <span
                    className="px-2.5 py-0.5 rounded-full text-xs font-semibold"
                    style={{
                      backgroundColor: `${subject.color}20`,
                      color: subject.color,
                    }}
                  >
                    {subject.code} • {subject.name}
                  </span>
                )}
                <span className="text-xs text-[var(--text-secondary)] font-medium">
                  {item.unit}
                </span>
              </div>

              <h1 id="detail-title" className="text-xl sm:text-2xl font-bold leading-snug">
                {item.title}
              </h1>

              <div className="flex flex-wrap items-center gap-4 mt-3">
                <AuthorChip stamp={item.createdBy} prefix="Added by" />
                {item.lastEditedBy.timestamp !== item.createdBy.timestamp && (
                  <AuthorChip stamp={item.lastEditedBy} prefix="Edited by" />
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onAskAI(item)}
                title="Ask AI about this item"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600/15 text-indigo-400 hover:bg-indigo-600/25 transition-colors cursor-pointer"
              >
                <Sparkles size={14} />
                Ask AI
              </button>
              <button
                type="button"
                onClick={() => onTogglePin(item.id)}
                title={item.isPinned ? 'Unpin' : 'Pin'}
                className={`p-2 rounded-xl border border-[var(--border-subtle)] transition-colors cursor-pointer ${
                  item.isPinned
                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                    : 'hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                <Pin size={15} />
              </button>
              <button
                type="button"
                onClick={() => onEdit(item)}
                title="Edit"
                className="p-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors cursor-pointer"
              >
                <Edit3 size={15} />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                title="Delete"
                className="p-2 rounded-xl border border-[var(--border-subtle)] hover:bg-red-500/15 hover:text-red-400 text-[var(--text-secondary)] transition-colors cursor-pointer"
              >
                <Trash2 size={15} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="p-2 rounded-xl hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
            {item.summary && (
              <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-secondary)]">
                {item.summary}
              </div>
            )}

            {/* Lab Fields */}
            {item.labFields && (
              <div className="grid grid-cols-1 gap-4">
                {item.labFields.aim && (
                  <div className="p-4 rounded-xl surface-card">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-1">
                      Aim / Objective
                    </div>
                    <p className="text-sm leading-relaxed">{item.labFields.aim}</p>
                  </div>
                )}
                {item.labFields.apparatus && (
                  <div className="p-4 rounded-xl surface-card">
                    <div className="text-xs font-bold uppercase tracking-wider text-cyan-400 mb-1">
                      Apparatus / Software Requirements
                    </div>
                    <p className="text-sm leading-relaxed">{item.labFields.apparatus}</p>
                  </div>
                )}
                {item.labFields.algorithm && (
                  <div className="p-4 rounded-xl surface-card">
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-400 mb-1.5">
                      Algorithm / Procedure
                    </div>
                    <pre className="text-sm whitespace-pre-wrap font-sans leading-relaxed text-[var(--text-primary)]">
                      {item.labFields.algorithm}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {/* Notes / Markdown */}
            {item.markdown && (
              <div className="p-4 rounded-xl surface-card">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Notes & Details
                </div>
                <div className="text-sm leading-relaxed space-y-2 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-[#FF4F00] [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_code]:font-mono [&_code]:text-xs [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:bg-[var(--bg-elevated)] [&_a]:text-[#38BDF8] [&_a]:underline">
                  <Markdown>{item.markdown}</Markdown>
                </div>
              </div>
            )}

            {/* Code Blocks */}
            {item.codeBlocks.length > 0 && (
              <div className="space-y-4">
                {item.codeBlocks.map((cb) => (
                  <div
                    key={cb.id}
                    className="rounded-xl overflow-hidden border border-[var(--border-strong)] bg-[#0d1117] text-slate-100"
                  >
                    <div className="flex items-center justify-between px-4 py-2.5 bg-[#161b22] border-b border-white/10">
                      <div className="flex items-center gap-2 text-xs font-mono">
                        <Code2 size={14} className="text-emerald-400" />
                        <span className="font-semibold">{cb.filename || 'snippet'}</span>
                        <span className="px-2 py-0.5 rounded bg-white/10 text-slate-300 text-[10px] uppercase">
                          {cb.language}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(cb.id, cb.code)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                      >
                        {copiedId === cb.id ? (
                          <>
                            <Check size={13} className="text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy size={13} />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-4 text-xs sm:text-sm font-mono overflow-x-auto leading-relaxed">
                      <code>{cb.code}</code>
                    </pre>
                  </div>
                ))}
              </div>
            )}

            {/* Sample Output & Viva Questions */}
            {item.labFields?.sampleOutput && (
              <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[#0d1117] text-emerald-300">
                <div className="px-4 py-2 bg-[#161b22] text-xs font-mono text-slate-300 border-b border-white/10">
                  Sample Output
                </div>
                <pre className="p-4 text-xs font-mono overflow-x-auto">
                  {item.labFields.sampleOutput}
                </pre>
              </div>
            )}

            {item.labFields && item.labFields.vivaQuestions.length > 0 && (
              <div className="p-4 rounded-xl surface-card">
                <div className="text-xs font-bold uppercase tracking-wider text-pink-400 mb-2">
                  Viva / Practical Exam Questions
                </div>
                <ul className="list-disc list-inside space-y-1.5 text-sm">
                  {item.labFields.vivaQuestions.map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Tags */}
            {item.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {item.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Attribution / Edit History */}
            <div className="pt-4 border-t border-[var(--border-subtle)]">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                <Clock size={13} />
                Group Edit History
              </div>
              <div className="space-y-2">
                {item.editHistory.map((entry, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 text-xs p-2.5 rounded-xl bg-[var(--bg-elevated)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CleanAvatarBadge user={entry} size="xs" />
                      <span className="font-semibold">{entry.name}</span>
                      <span className="text-[var(--text-secondary)] truncate">
                        {entry.summary}
                      </span>
                    </div>
                    <span className="text-[var(--text-muted)] shrink-0">
                      {new Date(entry.timestamp).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="CONFIRM_DELETE"
        message={`Permanently delete "${item?.title ?? 'this entry'}" from the group vault? This cannot be undone.`}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          if (item) onDelete(item.id);
        }}
      />
    </dialog>
  );
}
