import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { FolderPlus, X } from 'lucide-react';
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
  const [color, setColor] = useState<string>(AVATAR_COLORS[0]);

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
        className="w-[min(92vw,440px)] telemetry-panel telemetry-reticle shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderPlus size={15} className="text-[#FF4F00]" />
            <h1 id="subject-modal-title" className="font-mono text-xs font-bold uppercase tracking-wider">
              NEW_SUBJECT // REGISTER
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

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div>
            <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
              SUBJECT NAME *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Computer Networks"
              className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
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
                placeholder="e.g., CS304"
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
            CREATE_SUBJECT
          </button>
        </form>
      </motion.div>
    </dialog>
  );
}
