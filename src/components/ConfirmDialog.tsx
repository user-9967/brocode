import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'DELETE',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="confirm-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onCancel();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-[min(92vw,400px)] telemetry-panel telemetry-reticle p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle size={20} className="text-[#FF4F00] shrink-0 mt-0.5" />
          <div>
            <h1 id="confirm-dialog-title" className="font-mono text-sm font-bold uppercase">
              {title}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
              {message}
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="px-3.5 py-1.5 border border-[var(--border-subtle)] font-mono text-xs cursor-pointer"
          >
            CANCEL
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3.5 py-1.5 bg-[#FF4F00] hover:bg-[#e04600] text-white font-mono text-xs font-bold cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </dialog>
  );
}
