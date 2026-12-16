import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Edit3, FolderPlus, Plus, Trash2, X } from 'lucide-react';
import type { Subject, UserProfile } from '../types';
import { AVATAR_COLORS } from '../constants/avatars';
import {
  rememberSubjectName,
  suggestSubjectCode,
} from '../constants/subjectSuggestions';
import { createUniqueId, makeAuthorStamp } from '../services/storage';
import { SubjectNameInput } from './SubjectNameInput';

interface SubjectModalProps {
  open: boolean;
  subjects: Subject[];
  initialEditId?: string | null;
  currentUser: UserProfile;
  onClose: () => void;
  onSaveSubject: (subject: Subject, isEdit: boolean) => void;
  onDeleteSubject: (subjectId: string) => void;
}

export function SubjectModal({
  open,
  subjects,
  initialEditId = null,
  currentUser,
  onClose,
  onSaveSubject,
  onDeleteSubject,
}: SubjectModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const initialSubject = initialEditId
    ? subjects.find((s) => s.id === initialEditId) ?? null
    : null;

  const [editingId, setEditingId] = useState<string | null>(initialSubject?.id ?? null);
  const [name, setName] = useState(initialSubject?.name ?? '');
  const [code, setCode] = useState(initialSubject?.code ?? '');
  const [semester, setSemester] = useState(initialSubject?.semester ?? 'Semester 3');
  const [credits, setCredits] = useState(initialSubject?.credits ?? 4);
  const [color, setColor] = useState<string>(initialSubject?.color ?? AVATAR_COLORS[0]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const startEdit = (sub: Subject) => {
    setEditingId(sub.id);
    setName(sub.name);
    setCode(sub.code);
    setSemester(sub.semester);
    setCredits(sub.credits);
    setColor(sub.color);
    setConfirmDeleteId(null);
  };

  const resetToNew = () => {
    setEditingId(null);
    setName('');
    setCode('');
    setSemester('Semester 3');
    setCredits(4);
    setColor(AVATAR_COLORS[0]);
    setConfirmDeleteId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    const existing = editingId ? subjects.find((s) => s.id === editingId) : null;
    const finalCode = code.trim().toUpperCase() || suggestSubjectCode(name);
    rememberSubjectName({
      name: name.trim(),
      code: finalCode,
      semester: semester.trim() || 'Semester 3',
      credits,
      color,
    });
    onSaveSubject(
      {
        id: existing?.id ?? createUniqueId('sub'),
        name: name.trim(),
        code: finalCode,
        semester: semester.trim() || 'Semester 3',
        credits,
        color,
        icon: existing?.icon ?? 'book',
        createdBy: existing?.createdBy ?? makeAuthorStamp(currentUser),
      },
      Boolean(existing)
    );
    resetToNew();
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="subject-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-[min(94vw,520px)] max-h-[88dvh] flex flex-col telemetry-panel telemetry-reticle shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderPlus size={15} className="text-[#FF4F00]" />
            <h1 id="subject-modal-title" className="font-mono text-xs font-bold uppercase tracking-wider">
              SUBJECTS // CUSTOMIZE &amp; ADD
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Existing Subjects List (Rename / Customize / Delete) */}
          {subjects.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                  YOUR SUBJECTS ({subjects.length})
                </span>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetToNew}
                    className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#FF4F00] hover:underline cursor-pointer"
                  >
                    <Plus size={11} /> ADD NEW INSTEAD
                  </button>
                )}
              </div>

              <div className="max-h-44 overflow-y-auto border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-subtle)]">
                {subjects.map((sub) => {
                  const isEditing = editingId === sub.id;
                  const isConfirmingDel = confirmDeleteId === sub.id;
                  return (
                    <div key={sub.id} className="px-3 py-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: sub.color }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              <span className="font-mono text-[#FF4F00] mr-1.5">
                                {sub.code}
                              </span>
                              {sub.name}
                            </div>
                            <div className="font-mono text-[10px] text-[var(--text-muted)]">
                              {sub.semester} • {sub.credits} Credits
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(sub)}
                            title={`Edit ${sub.code}`}
                            aria-label={`Edit ${sub.name}`}
                            className={`p-1.5 border font-mono text-[10px] cursor-pointer ${
                              isEditing
                                ? 'border-[#FF4F00] bg-[#FF4F00]/15 text-[#FF4F00]'
                                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Edit3 size={12} />
                          </button>
                          {subjects.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteId(isConfirmingDel ? null : sub.id)
                              }
                              title={`Delete ${sub.code}`}
                              aria-label={`Delete ${sub.name}`}
                              className="p-1.5 border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[#FF4F00] hover:text-[#FF4F00] cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>

                      {isConfirmingDel && (
                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-mono text-[#FF4F00]">
                          <span>Delete {sub.code}? Notes move to first subject.</span>
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-0.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSubject(sub.id);
                                if (editingId === sub.id) resetToNew();
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-0.5 bg-[#FF4F00] text-white font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Create / Edit Subject Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5 pt-1 border-t border-[var(--border-subtle)]">
            <div className="font-mono text-[11px] font-bold text-[#FF4F00]">
              {editingId ? 'EDITING SELECTED SUBJECT' : 'ADD NEW SUBJECT'}
            </div>

            <div>
              <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                SUBJECT NAME *
              </label>
              <SubjectNameInput
                value={name}
                vaultSubjects={subjects}
                required
                autoFocus
                placeholder="Type subject name for live suggestions (e.g., Computer Networks)..."
                onChange={(nextName) => {
                  setName(nextName);
                  if (!editingId && !code.trim() && nextName.trim().length >= 3) {
                    // Keep code placeholder reactive without overwriting manual code
                  }
                }}
                onSelectSuggestion={(s) => {
                  if (!editingId && s.existingSubjectId) {
                    const found = subjects.find((sub) => sub.id === s.existingSubjectId);
                    if (found) {
                      startEdit(found);
                      return;
                    }
                  }
                  setName(s.name);
                  setCode(s.code);
                  setSemester(s.semester);
                  setCredits(s.credits);
                  if (s.color) setColor(s.color);
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                  COURSE CODE *
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={name.trim() ? suggestSubjectCode(name) : 'e.g., CS304'}
                  className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                  CREDITS
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={credits}
                  onChange={(e) => setCredits(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                SEMESTER
              </label>
              <input
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="Semester 3"
                className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1.5">
                SUBJECT COLOR
              </label>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-6 h-6 rounded-full cursor-pointer ${
                      color === c ? 'ring-2 ring-offset-2 ring-[var(--text-primary)]' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 font-mono text-xs font-bold bg-[#FF4F00] hover:bg-[#e04600] text-white cursor-pointer"
            >
              {editingId ? 'SAVE_SUBJECT_CHANGES' : 'CREATE_SUBJECT'}
            </button>
          </form>
        </div>
      </motion.div>
    </dialog>
  );
}
