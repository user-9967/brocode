import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import type { Subject, UserProfile } from '../types';
import { AVATAR_COLORS } from '../constants/avatars';

interface SubjectModalProps {
  open: boolean;
  currentUser: UserProfile;
  onClose: () => void;
  onCreateSubject: (subject: Subject) => void;
}

export function SubjectModal({
  open,
  currentUser,
  onClose,
  onCreateSubject,
}: SubjectModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [semester, setSemester] = useState('Semester 3');
  const [credits, setCredits] = useState(4);
  const [color, setColor] = useState(AVATAR_COLORS[0]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    onCreateSubject({
      id: `sub-${Date.now().toString(36)}`,
      name: name.trim(),
      code: code.trim().toUpperCase(),
      semester: semester.trim() || 'Semester 3',
      credits,
      color,
      icon: 'book',
      createdBy: {
        userId: currentUser.id,
        name: currentUser.name,
        avatarType: currentUser.avatarType,
        avatarValue: currentUser.avatarValue,
        color: currentUser.color,
        timestamp: new Date().toISOString(),
      },
    });
    setName('');
    setCode('');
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
        className="w-[min(92vw,440px)] rounded-2xl glass-panel shadow-2xl p-5"
      >
        <div className="flex items-center justify-between mb-4">
          <h1 id="subject-modal-title" className="text-lg font-bold">
            Add College Subject
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Subject Name *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Computer Networks"
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Course Code *
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g., CS304"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Credits
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={credits}
                onChange={(e) => setCredits(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Semester
            </label>
            <input
              type="text"
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              placeholder="Semester 3"
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Subject Color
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
            className="w-full py-2.5 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 cursor-pointer"
          >
            Create Subject
          </button>
        </form>
      </motion.div>
    </dialog>
  );
}
