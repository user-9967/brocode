import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import Markdown from 'react-markdown';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FlaskConical,
  Paperclip,
  Pin,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Subject, VaultItem } from '../types';
import { formatBytes, getAttachmentUrl } from '../services/storage';
import { AuthorChip, CleanAvatarBadge } from './AvatarBadge';
import { ConfirmDialog } from './ConfirmDialog';

interface ItemDetailModalProps {
  item: VaultItem | null;
  subject?: Subject;
  passkey: string;
  onClose: () => void;
  onEdit: (item: VaultItem) => void;
  onDelete: (id: string) => void;
  onTogglePin: (id: string) => void;
  onCycleStatus?: (id: string, nextStatus: 'not-started' | 'in-progress' | 'mastered') => void;
  onAskAI: (item: VaultItem) => void;
}

const TYPE_META = {
  syllabus: { label: 'SYLLABUS', Icon: BookOpen, accent: 'text-[#38BDF8] border-[#38BDF8]/40 bg-[#38BDF8]/10' },
  note: { label: 'NOTE', Icon: FileText, accent: 'text-[var(--text-primary)] border-[var(--border-strong)] bg-[var(--bg-elevated)]' },
  code: { label: 'CODE', Icon: Code2, accent: 'text-[#35D07F] border-[#35D07F]/40 bg-[#35D07F]/10' },
  lab: { label: 'LAB_VAULT', Icon: FlaskConical, accent: 'text-[#FF4F00] border-[#FF4F00]/40 bg-[#FF4F00]/10' },
};

const STATUS_CYCLE: Array<{
  id: 'not-started' | 'in-progress' | 'mastered';
  label: string;
  style: string;
}> = [
  {
    id: 'not-started',
    label: 'NOT STARTED',
    style: 'border-[var(--border-subtle)] text-[var(--text-muted)]',
  },
  {
    id: 'in-progress',
    label: 'IN PROGRESS',
    style: 'border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]',
  },
  {
    id: 'mastered',
    label: 'MASTERED',
    style: 'border-[#35D07F]/50 bg-[#35D07F]/12 text-[#35D07F]',
  },
];

export function ItemDetailModal({
  item,
  subject,
  passkey,
  onClose,
  onEdit,
  onDelete,
  onTogglePin,
  onCycleStatus,
  onAskAI,
}: ItemDetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewAttId, setPreviewAttId] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (item && !dialog.open) {
      dialog.showModal();
    } else if (!item && dialog.open) {
      dialog.close();
    }
    if (item && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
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
          className="w-[min(95vw,840px)] max-h-[88dvh] flex flex-col telemetry-panel telemetry-reticle shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-2 font-mono text-[11px]">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 border font-bold ${
                    TYPE_META[item.type].accent
                  }`}
                >
                  {(() => {
                    const Icon = TYPE_META[item.type].Icon;
                    return <Icon size={11} />;
                  })()}
                  {TYPE_META[item.type].label}
                </span>
                {subject && (
                  <span className="px-2 py-0.5 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-semibold">
                    {subject.code} • {subject.name}
                  </span>
                )}
                <span className="text-[var(--text-secondary)]">{item.unit}</span>
                {onCycleStatus && (() => {
                  const curIdx = STATUS_CYCLE.findIndex(
                    (s) => s.id === (item.status ?? 'in-progress')
                  );
                  const cur = STATUS_CYCLE[curIdx >= 0 ? curIdx : 1];
                  const next = STATUS_CYCLE[((curIdx >= 0 ? curIdx : 1) + 1) % STATUS_CYCLE.length];
                  return (
                    <button
                      type="button"
                      onClick={() => onCycleStatus(item.id, next.id)}
                      title="Click to update your study prep status"
                      className={`inline-flex items-center gap-1 px-2 py-0.5 border font-bold cursor-pointer ${cur.style}`}
                    >
                      <CheckCircle2 size={10} />
                      {cur.label}
                    </button>
                  );
                })()}
              </div>

              <h1 id="detail-title" className="font-display text-xl sm:text-2xl font-bold leading-snug">
                {item.title}
              </h1>

              <div className="flex flex-wrap items-center gap-4 mt-3">
                <AuthorChip stamp={item.createdBy} prefix="Added by" />
                {item.lastEditedBy.timestamp !== item.createdBy.timestamp && (
                  <AuthorChip stamp={item.lastEditedBy} prefix="Edited by" />
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onAskAI(item)}
                title="Ask CHOTU about this item"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--border-strong)] bg-[#161A1E] text-white hover:border-[#FF4F00] font-mono text-xs font-semibold cursor-pointer"
              >
                <Sparkles size={13} className="text-white" />
                <span>CHOTU</span>
              </button>
              <button
                type="button"
                onClick={() => onTogglePin(item.id)}
                title={item.isPinned ? 'Unpin' : 'Pin'}
                className={`p-2 border transition-colors cursor-pointer ${
                  item.isPinned
                    ? 'bg-[#FF4F00]/15 text-[#FF4F00] border-[#FF4F00]'
                    : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)]'
                }`}
              >
                <Pin size={14} />
              </button>
              <button
                type="button"
                onClick={() => onEdit(item)}
                title="Edit"
                className="p-2 border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Edit3 size={14} />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                title="Delete"
                className="p-2 border border-[var(--border-subtle)] hover:border-[#FF4F00] hover:text-[#FF4F00] text-[var(--text-secondary)] transition-colors cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div ref={bodyRef} className="p-5 sm:p-6 overflow-y-auto space-y-5">
            {item.summary && (
              <div className="p-3.5 bg-[var(--bg-canvas)] border-l-2 border-[#FF4F00] text-sm text-[var(--text-secondary)]">
                {item.summary}
              </div>
            )}

            {/* Lab Fields */}
            {item.labFields && (
              <div className="grid grid-cols-1 gap-3.5">
                {item.labFields.aim && (
                  <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                    <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FF4F00] mb-1">
                      AIM // OBJECTIVE
                    </div>
                    <p className="text-sm leading-relaxed">{item.labFields.aim}</p>
                  </div>
                )}
                {item.labFields.apparatus && (
                  <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                    <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#38BDF8] mb-1">
                      APPARATUS // ENVIRONMENT
                    </div>
                    <p className="text-sm leading-relaxed">{item.labFields.apparatus}</p>
                  </div>
                )}
                {item.labFields.algorithm && (
                  <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                    <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#35D07F] mb-1.5">
                      ALGORITHM // PROCEDURE
                    </div>
                    <pre className="text-sm whitespace-pre-wrap font-sans leading-relaxed text-[var(--text-primary)]">
                      {item.labFields.algorithm}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {/* Attached Syllabus / Reference Files */}
            {item.attachments && item.attachments.length > 0 && (
              <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-3">
                <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#38BDF8] flex items-center gap-1.5">
                  <Paperclip size={12} />
                  ATTACHED_FILES ({item.attachments.length})
                </div>
                <div className="space-y-2">
                  {item.attachments.map((att) => {
                    const isPdf =
                      att.mimeType.includes('pdf') ||
                      att.name.toLowerCase().endsWith('.pdf');
                    const isImg = att.mimeType.startsWith('image/');
                    const canPreview = isPdf || isImg;
                    const inlineUrl = getAttachmentUrl(att, passkey, false);
                    const dlUrl = getAttachmentUrl(att, passkey, true);
                    const isPreviewing = previewAttId === att.id;

                    return (
                      <div
                        key={att.id}
                        className="border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      >
                        <div className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <Paperclip size={13} className="text-[#38BDF8] shrink-0" />
                            <span className="font-mono font-semibold truncate">
                              {att.name}
                            </span>
                            <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                              {formatBytes(att.size)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {canPreview && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewAttId(isPreviewing ? null : att.id)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#38BDF8]/40 text-[#38BDF8] hover:bg-[#38BDF8]/10 font-mono text-[11px] cursor-pointer"
                              >
                                <Eye size={11} />
                                {isPreviewing ? 'HIDE' : 'PREVIEW'}
                              </button>
                            )}
                            {canPreview && (
                              <a
                                href={inlineUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] font-mono text-[11px]"
                              >
                                <ExternalLink size={11} />
                                OPEN
                              </a>
                            )}
                            <a
                              href={dlUrl}
                              download={att.name}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#FF4F00] hover:bg-[#e04600] text-white font-mono text-[11px] font-bold"
                            >
                              <Download size={11} />
                              SAVE
                            </a>
                          </div>
                        </div>

                        {isPreviewing && (
                          <div className="border-t border-[var(--border-subtle)] bg-[#0d1117] p-2">
                            {isImg ? (
                              <img
                                src={inlineUrl}
                                alt={att.name}
                                className="max-h-[420px] mx-auto object-contain"
                              />
                            ) : (
                              <iframe
                                src={inlineUrl}
                                title={att.name}
                                className="w-full h-[420px] bg-white"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Notes / Markdown */}
            {item.markdown && (
              <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  NOTES // DETAILS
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
                    className="overflow-hidden border border-[var(--border-strong)] bg-[#0d1117] text-slate-100"
                  >
                    <div className="flex items-center justify-between px-4 py-2 bg-[#161a1e] border-b border-white/10">
                      <div className="flex items-center gap-2 text-xs font-mono">
                        <Code2 size={14} className="text-[#35D07F]" />
                        <span className="font-semibold">{cb.filename || 'snippet'}</span>
                        <span className="px-2 py-0.5 bg-white/10 text-slate-300 text-[10px] uppercase">
                          {cb.language}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(cb.id, cb.code)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[11px] font-medium border border-white/15 hover:border-[#35D07F] transition-colors cursor-pointer"
                      >
                        {copiedId === cb.id ? (
                          <>
                            <Check size={12} className="text-[#35D07F]" />
                            COPIED
                          </>
                        ) : (
                          <>
                            <Copy size={12} />
                            COPY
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
              <div className="overflow-hidden border border-[var(--border-subtle)] bg-[#0d1117] text-[#35D07F]">
                <div className="px-4 py-2 bg-[#161a1e] font-mono text-[11px] text-slate-300 border-b border-white/10 uppercase">
                  SAMPLE_OUTPUT
                </div>
                <pre className="p-4 text-xs font-mono overflow-x-auto">
                  {item.labFields.sampleOutput}
                </pre>
              </div>
            )}

            {item.labFields && item.labFields.vivaQuestions.length > 0 && (
              <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FF4F00] mb-2">
                  VIVA // PRACTICAL EXAM QUESTIONS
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
                    className="px-2.5 py-0.5 font-mono text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Attribution / Edit History */}
            <div className="pt-4 border-t border-[var(--border-subtle)]">
              <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2.5">
                <Clock size={12} />
                EDIT_HISTORY
              </div>
              <div className="space-y-1.5">
                {item.editHistory.map((entry, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 text-xs p-2.5 border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CleanAvatarBadge user={entry} size="xs" />
                      <span className="font-semibold">{entry.name}</span>
                      <span className="text-[var(--text-secondary)] truncate">
                        {entry.summary}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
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
