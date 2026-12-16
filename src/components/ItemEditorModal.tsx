import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { FileEdit, Paperclip, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type {
  CodeBlock,
  ItemType,
  LabFields,
  Subject,
  UserProfile,
  VaultAttachment,
  VaultItem,
} from '../types';
import { aiAutoTagAndSummarize } from '../services/ai';
import {
  rememberSubjectName,
  suggestSubjectCode,
} from '../constants/subjectSuggestions';
import {
  createUniqueId,
  formatBytes,
  makeAuthorStamp,
  uploadVaultAttachment,
} from '../services/storage';
import { ConfirmDialog } from './ConfirmDialog';
import { SubjectNameInput } from './SubjectNameInput';

interface ItemEditorModalProps {
  open: boolean;
  editingItem: VaultItem | null;
  defaultType?: ItemType;
  passkey: string;
  subjects: Subject[];
  currentUser: UserProfile;
  geminiKey: string;
  onClose: () => void;
  onEnsureSubject: (draft: {
    name: string;
    code: string;
    semester: string;
    credits: number;
  }) => Subject;
  onSave: (item: VaultItem) => void;
}

const LANGUAGES = ['cpp', 'python', 'java', 'c', 'javascript', 'typescript', 'sql', 'bash'];

export function ItemEditorModal({
  open,
  editingItem,
  defaultType = 'note',
  passkey,
  subjects,
  currentUser,
  geminiKey,
  onClose,
  onEnsureSubject,
  onSave,
}: ItemEditorModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const initialSub =
    subjects.find((s) => s.id === editingItem?.subjectId) ?? subjects[0];
  const [type, setType] = useState<ItemType>(editingItem?.type ?? defaultType);
  const [subjectName, setSubjectName] = useState<string>(initialSub?.name ?? '');
  const [subjectCodeDraft, setSubjectCodeDraft] = useState<string>(initialSub?.code ?? '');
  const [subjectSemDraft, setSubjectSemDraft] = useState<string>(
    initialSub?.semester ?? 'Semester 3'
  );
  const [subjectCreditsDraft, setSubjectCreditsDraft] = useState<number>(
    initialSub?.credits ?? 4
  );
  const [unit, setUnit] = useState(editingItem?.unit ?? 'Unit 1');
  const [title, setTitle] = useState(editingItem?.title ?? '');
  const [summary, setSummary] = useState(editingItem?.summary ?? '');
  const [markdown, setMarkdown] = useState(editingItem?.markdown ?? '');
  const [tagsInput, setTagsInput] = useState(editingItem?.tags.join(', ') ?? '');
  const [status, setStatus] = useState<'not-started' | 'in-progress' | 'mastered'>(
    editingItem?.status ?? 'in-progress'
  );
  const [codeBlocks, setCodeBlocks] = useState<CodeBlock[]>(
    editingItem?.codeBlocks ?? []
  );
  const [attachments, setAttachments] = useState<VaultAttachment[]>(
    editingItem?.attachments ?? []
  );
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [labFields, setLabFields] = useState<LabFields>(
    editingItem?.labFields ?? {
      aim: '',
      apparatus: '',
      algorithm: '',
      sampleOutput: '',
      vivaQuestions: [],
    }
  );
  const [vivaInput, setVivaInput] = useState(
    editingItem?.labFields?.vivaQuestions.join('\n') ?? ''
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const requestClose = () => {
    if (isDirty) {
      setConfirmDiscardOpen(true);
    } else {
      onClose();
    }
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    const selected = Array.from(fileList ?? []);
    if (selected.length === 0) return;
    setUploadingFiles(true);
    setUploadError('');
    const uploaded: VaultAttachment[] = [];
    const errors: string[] = [];

    for (const file of selected) {
      const res = await uploadVaultAttachment(passkey, file);
      if (res.ok && res.attachment) {
        uploaded.push(res.attachment);
      } else {
        errors.push(res.error || `Failed uploading ${file.name}`);
      }
    }

    if (uploaded.length > 0) {
      setIsDirty(true);
      setAttachments((prev) => [...prev, ...uploaded]);
      if (!title.trim()) {
        const baseName = uploaded[0].name
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .trim();
        if (baseName) setTitle(baseName);
      }
    }
    if (errors.length > 0) {
      setUploadError(errors.join(' • '));
    }
    setUploadingFiles(false);
  };

  const handleAddCodeBlock = () => {
    setIsDirty(true);
    setCodeBlocks((prev) => [
      ...prev,
      {
        id: createUniqueId('cb'),
        filename: `snippet_${prev.length + 1}.cpp`,
        language: 'cpp',
        code: '',
      },
    ]);
  };

  const handleAIAutoFill = async () => {
    if (!title.trim() && !markdown.trim()) return;
    setAiLoading(true);
    const combined = [
      markdown,
      labFields.aim,
      labFields.algorithm,
      codeBlocks.map((c) => c.code).join('\n'),
    ].join('\n');
    const result = await aiAutoTagAndSummarize(geminiKey, title, combined);
    setAiLoading(false);
    if (result) {
      setIsDirty(true);
      setSummary(result.summary);
      setTagsInput(result.tags.join(', '));
    }
  };

  const matchedSubject = subjects.find(
    (s) => s.name.trim().toLowerCase() === subjectName.trim().toLowerCase()
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const cleanSubName = subjectName.trim() || subjects[0]?.name || 'General';
    const subject =
      matchedSubject ??
      onEnsureSubject({
        name: cleanSubName,
        code: subjectCodeDraft.trim().toUpperCase() || suggestSubjectCode(cleanSubName),
        semester: subjectSemDraft || 'Semester 3',
        credits: subjectCreditsDraft || 4,
      });
    rememberSubjectName(subject);
    const stamp = makeAuthorStamp(currentUser);

    const cleanedTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const cleanedCode = codeBlocks.filter((c) => c.code.trim().length > 0);
    const cleanedViva = vivaInput
      .split('\n')
      .map((q) => q.trim())
      .filter(Boolean);

    const nextItem: VaultItem = {
      id: editingItem?.id ?? createUniqueId('item'),
      type,
      subjectId: subject.id,
      semester: subject.semester ?? 'Semester 3',
      unit: unit.trim() || 'General',
      title: title.trim(),
      summary: summary.trim(),
      markdown: markdown.trim(),
      codeBlocks: cleanedCode,
      attachments,
      labFields:
        type === 'lab'
          ? {
              ...labFields,
              vivaQuestions: cleanedViva,
            }
          : undefined,
      tags: cleanedTags,
      isPinned: editingItem?.isPinned ?? false,
      status,
      createdBy: editingItem?.createdBy ?? stamp,
      lastEditedBy: stamp,
      editHistory: [
        ...(editingItem?.editHistory ?? []),
        {
          ...stamp,
          action: editingItem ? 'edited' : 'created',
          summary: editingItem ? `Updated ${type} entry` : `Created ${type} entry`,
        },
      ],
    };

    onSave(nextItem);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="editor-title"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-[min(95vw,760px)] max-h-[90dvh] flex flex-col telemetry-panel telemetry-reticle shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileEdit size={15} className="text-[#FF4F00]" />
            <h1 id="editor-title" className="font-mono text-xs sm:text-sm font-bold uppercase tracking-wider">
              {editingItem ? 'EDIT_ENTRY' : 'NEW_VAULT_ENTRY'}
            </h1>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close editor"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {/* Type Selector */}
          <div className="grid grid-cols-4 gap-2">
            {(['syllabus', 'note', 'code', 'lab'] as ItemType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setIsDirty(true);
                  setType(t);
                }}
                className={`py-2 px-3 font-mono text-xs font-semibold uppercase border transition-colors cursor-pointer ${
                  type === t
                    ? 'bg-[#FF4F00] text-white border-[#FF4F00]'
                    : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t === 'lab' ? 'Lab Vault' : t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                SUBJECT (TYPE TO CUSTOMIZE)
              </label>
              <SubjectNameInput
                compact
                value={subjectName}
                vaultSubjects={subjects}
                placeholder="Pick or type custom subject..."
                onChange={(nextVal) => {
                  setIsDirty(true);
                  setSubjectName(nextVal);
                  setSubjectCodeDraft('');
                }}
                onSelectSuggestion={(s) => {
                  setIsDirty(true);
                  setSubjectName(s.name);
                  setSubjectCodeDraft(s.code);
                  setSubjectSemDraft(s.semester);
                  setSubjectCreditsDraft(s.credits);
                }}
              />
              {!matchedSubject && subjectName.trim().length >= 2 && (
                <p className="font-mono text-[10px] text-[#FF4F00] mt-1">
                  + New custom subject ({subjectCodeDraft || suggestSubjectCode(subjectName)}) will be created
                </p>
              )}
            </div>
            <div>
              <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                UNIT / LAB NUMBER
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => {
                  setIsDirty(true);
                  setUnit(e.target.value);
                }}
                placeholder="e.g., Unit 2 or Lab 5"
                className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                PREP STATUS
              </label>
              <select
                value={status}
                onChange={(e) => {
                  setIsDirty(true);
                  setStatus(e.target.value as 'not-started' | 'in-progress' | 'mastered');
                }}
                className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-xs font-mono"
              >
                <option value="not-started">Not Started</option>
                <option value="in-progress">In Progress</option>
                <option value="mastered">Mastered / Ready</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
              TITLE *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => {
                setIsDirty(true);
                setTitle(e.target.value);
              }}
              placeholder="e.g., Dijkstra Shortest Path Lab or Unit 3 OS Notes"
              className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
            />
          </div>

          {/* Lab-specific fields */}
          {type === 'lab' && (
            <div className="p-4 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-3">
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FF4F00]">
                LABORATORY DETAILS
              </div>
              <input
                type="text"
                value={labFields.aim}
                onChange={(e) => {
                  setIsDirty(true);
                  setLabFields({ ...labFields, aim: e.target.value });
                }}
                placeholder="Aim / Objective of the experiment"
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
              />
              <input
                type="text"
                value={labFields.apparatus}
                onChange={(e) => {
                  setIsDirty(true);
                  setLabFields({ ...labFields, apparatus: e.target.value });
                }}
                placeholder="Apparatus / Compiler / Software needed"
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
              />
              <textarea
                rows={3}
                value={labFields.algorithm}
                onChange={(e) => {
                  setIsDirty(true);
                  setLabFields({ ...labFields, algorithm: e.target.value });
                }}
                placeholder="Algorithm / Step-by-step procedure..."
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
              />
              <textarea
                rows={2}
                value={labFields.sampleOutput}
                onChange={(e) => {
                  setIsDirty(true);
                  setLabFields({ ...labFields, sampleOutput: e.target.value });
                }}
                placeholder="Sample Input / Output..."
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm font-mono"
              />
              <textarea
                rows={2}
                value={vivaInput}
                onChange={(e) => {
                  setIsDirty(true);
                  setVivaInput(e.target.value);
                }}
                placeholder="Viva Questions (one per line)..."
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
              />
            </div>
          )}

          {/* Syllabus / Reference File Attachments */}
          <div className="p-3.5 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-[11px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Paperclip size={12} className="text-[#38BDF8]" />
                <span>
                  {type === 'syllabus'
                    ? `SYLLABUS_FILES // PDF, DOCS & IMAGES (${attachments.length})`
                    : `ATTACH_FILES // PDF, SLIDES, IMAGES (${attachments.length})`}
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#38BDF8]/12 border border-[#38BDF8]/45 hover:bg-[#38BDF8]/20 text-[#38BDF8] font-mono text-[11px] font-bold cursor-pointer">
                <Upload size={12} />
                {uploadingFiles ? 'UPLOADING...' : 'UPLOAD_FILE'}
                <input
                  type="file"
                  multiple
                  disabled={uploadingFiles}
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.zip,.c,.cpp,.py,.java,.js,.ts,.sql"
                  onChange={(e) => {
                    handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            {uploadError && (
              <p className="font-mono text-[11px] text-[#FF4F00]">{uploadError}</p>
            )}

            {attachments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Attach official syllabus PDFs, lecture slides, scanned notes, or lab manuals (up to 4 MB per file).
              </p>
            ) : (
              <div className="space-y-1.5">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Paperclip size={12} className="text-[#38BDF8] shrink-0" />
                      <span className="font-mono truncate">{att.name}</span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                        {formatBytes(att.size)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDirty(true);
                        setAttachments((prev) => prev.filter((a) => a.id !== att.id));
                      }}
                      aria-label={`Remove ${att.name}`}
                      className="p-1 text-[var(--text-muted)] hover:text-[#FF4F00] cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
              NOTES / SYLLABUS TOPICS (MARKDOWN SUPPORTED)
            </label>
            <textarea
              rows={5}
              value={markdown}
              onChange={(e) => {
                setIsDirty(true);
                setMarkdown(e.target.value);
              }}
              placeholder="Paste syllabus topics, lecture notes, formulas, or exam tips..."
              className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
            />
          </div>

          {/* Code Snippets Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                CODE_SNIPPETS ({codeBlocks.length})
              </label>
              <button
                type="button"
                onClick={handleAddCodeBlock}
                className="inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[11px] font-semibold border border-[#35D07F]/40 bg-[#35D07F]/10 text-[#35D07F] hover:bg-[#35D07F]/20 cursor-pointer"
              >
                <Plus size={12} /> PASTE_CODE
              </button>
            </div>

            {codeBlocks.map((cb, idx) => (
              <div
                key={cb.id}
                className="p-3 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={cb.filename}
                    onChange={(e) => {
                      setIsDirty(true);
                      const next = [...codeBlocks];
                      next[idx] = { ...cb, filename: e.target.value };
                      setCodeBlocks(next);
                    }}
                    placeholder="filename.cpp"
                    className="flex-1 px-2.5 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono"
                  />
                  <select
                    value={cb.language}
                    onChange={(e) => {
                      setIsDirty(true);
                      const next = [...codeBlocks];
                      next[idx] = { ...cb, language: e.target.value };
                      setCodeBlocks(next);
                    }}
                    className="px-2.5 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDirty(true);
                      setCodeBlocks(codeBlocks.filter((item) => item.id !== cb.id));
                    }}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[#FF4F00] cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={cb.code}
                  onChange={(e) => {
                    setIsDirty(true);
                    const next = [...codeBlocks];
                    next[idx] = { ...cb, code: e.target.value };
                    setCodeBlocks(next);
                  }}
                  placeholder="Paste your C/C++/Python/Java/SQL code here..."
                  className="w-full px-3 py-2 bg-[#0d1117] text-slate-100 border border-white/10 text-xs font-mono focus:outline-none"
                />
              </div>
            ))}
          </div>

          {/* Summary & Tags + AI Helper */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-mono text-[11px] text-[var(--text-secondary)]">
                  SHORT SUMMARY
                </label>
                <button
                  type="button"
                  onClick={handleAIAutoFill}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[#35D07F] hover:underline cursor-pointer"
                >
                  <Sparkles size={11} />
                  {aiLoading ? 'GENERATING...' : 'AI_AUTO_FILL'}
                </button>
              </div>
              <input
                type="text"
                value={summary}
                onChange={(e) => {
                  setIsDirty(true);
                  setSummary(e.target.value);
                }}
                placeholder="1-line summary for quick scanning"
                className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                TAGS (COMMA-SEPARATED)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => {
                  setIsDirty(true);
                  setTagsInput(e.target.value);
                }}
                placeholder="Midterm, Viva, Sorting, Important"
                className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={requestClose}
              className="px-4 py-2 border border-[var(--border-subtle)] font-mono text-xs cursor-pointer"
            >
              CANCEL
            </button>
            <button
              type="submit"
              className="px-5 py-2 font-mono text-xs font-bold text-white bg-[#FF4F00] hover:bg-[#e04600] cursor-pointer"
            >
              {editingItem ? 'SAVE_CHANGES' : 'PUBLISH_TO_VAULT'}
            </button>
          </div>
        </form>
      </motion.div>

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="DISCARD_CHANGES"
        message="You have unsaved edits. Discard them and close the editor?"
        confirmLabel="DISCARD"
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onClose();
        }}
      />
    </dialog>
  );
}
