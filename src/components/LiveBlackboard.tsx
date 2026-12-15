import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  BookmarkPlus,
  Check,
  Clock,
  Copy,
  FileText,
  Trash2,
} from 'lucide-react';
import type {
  BlackboardSnapshot,
  LiveBlackboardState,
  UserProfile,
} from '../types';
import { CleanAvatarBadge, FounderBadge } from './AvatarBadge';
import { ConfirmDialog } from './ConfirmDialog';
import { createUniqueId, isFounderEntity, makeAuthorStamp } from '../services/storage';

interface LiveBlackboardProps {
  board: LiveBlackboardState;
  currentUser: UserProfile;
  onUpdateBoard: (
    next: LiveBlackboardState,
    meta?: { deletedSnapshotId?: string }
  ) => void;
  onPublishNoteToVault: (noteText: string, title?: string) => void;
}

export function LiveBlackboard({
  board,
  currentUser,
  onUpdateBoard,
  onPublishNoteToVault,
}: LiveBlackboardProps) {
  const [copied, setCopied] = useState(false);
  const [pendingDeleteSnap, setPendingDeleteSnap] = useState<BlackboardSnapshot | null>(null);
  const snapshots = board.snapshots ?? [];

  const makeStamp = () => makeAuthorStamp(currentUser);

  const handleSaveSnapshot = () => {
    if (!board.liveNotes.trim()) return;
    const snap: BlackboardSnapshot = {
      id: createUniqueId('snap'),
      title: board.title.trim() || `Board Snapshot ${snapshots.length + 1}`,
      content: board.liveNotes,
      savedBy: makeStamp(),
    };
    onUpdateBoard({
      ...board,
      snapshots: [snap, ...snapshots],
      lastEditedBy: makeStamp(),
    });
  };

  const handleLoadSnapshot = (snap: BlackboardSnapshot) => {
    onUpdateBoard({
      ...board,
      title: snap.title,
      liveNotes: snap.content,
      lastEditedBy: makeStamp(),
    });
  };

  const handleDeleteSnapshot = (id: string) => {
    onUpdateBoard(
      {
        ...board,
        snapshots: snapshots.filter((s) => s.id !== id),
      },
      { deletedSnapshotId: id }
    );
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(board.liveNotes);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore
    }
  };

  const lineCount = board.liveNotes ? board.liveNotes.split('\n').length : 0;
  const wordCount = board.liveNotes.trim()
    ? board.liveNotes.trim().split(/\s+/).length
    : 0;

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="grid grid-cols-1 xl:grid-cols-12 gap-4"
    >
      {/* Main Typing Blackboard */}
      <div className="xl:col-span-8 telemetry-panel telemetry-reticle flex flex-col">
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <span className="w-2 h-2 rounded-full bg-[#35D07F] animate-pulse shrink-0" />
            <input
              type="text"
              value={board.title}
              onChange={(e) =>
                onUpdateBoard({
                  ...board,
                  title: e.target.value,
                  lastEditedBy: makeStamp(),
                })
              }
              aria-label="Blackboard title"
              placeholder="BLACKBOARD TITLE (E.G. OS UNIT 3 LECTURE)"
              className="w-full bg-transparent font-mono text-xs font-bold uppercase tracking-wider focus:outline-none text-[var(--text-primary)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--border-subtle)] hover:border-[var(--border-strong)] font-mono text-[11px] text-[var(--text-secondary)] cursor-pointer"
            >
              {copied ? <Check size={12} className="text-[#35D07F]" /> : <Copy size={12} />}
              {copied ? 'COPIED' : 'COPY'}
            </button>
            <button
              type="button"
              onClick={handleSaveSnapshot}
              disabled={!board.liveNotes.trim()}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#35D07F]/50 bg-[#35D07F]/10 hover:bg-[#35D07F]/20 disabled:opacity-40 font-mono text-[11px] font-semibold text-[#35D07F] cursor-pointer"
            >
              <Archive size={12} />
              SAVE_FOREVER
            </button>
            <button
              type="button"
              onClick={() => onPublishNoteToVault(board.liveNotes, board.title)}
              disabled={!board.liveNotes.trim()}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#FF4F00] hover:bg-[#e04600] disabled:opacity-40 text-white font-mono text-[11px] font-bold cursor-pointer"
            >
              <BookmarkPlus size={12} />
              FILE_TO_VAULT
            </button>
          </div>
        </div>

        <textarea
          value={board.liveNotes}
          onChange={(e) =>
            onUpdateBoard({
              ...board,
              liveNotes: e.target.value,
              lastEditedBy: makeStamp(),
            })
          }
          placeholder="Start typing live lecture notes, syllabus updates, formulas, or code snippets... Auto-saved permanently and synced across connected group members."
          className="flex-1 min-h-[300px] sm:min-h-[480px] w-full p-4 sm:p-5 bg-[var(--bg-board)] text-[#EDEAE0] font-mono text-xs sm:text-sm leading-relaxed focus:outline-none resize-y"
        />

        <div className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-secondary)]">
          <div className="flex items-center gap-3">
            {board.lastEditedBy ? (
              <span className="flex items-center gap-1.5 flex-wrap">
                <CleanAvatarBadge user={board.lastEditedBy} size="xs" />
                <span>LAST_EDIT: {board.lastEditedBy.name}</span>
                {isFounderEntity(board.lastEditedBy) && <FounderBadge compact />}
              </span>
            ) : (
              <span>READY</span>
            )}
            <span className="text-[var(--text-muted)]">
              {lineCount} LINES • {wordCount} WORDS
            </span>
          </div>
        </div>
      </div>

      {/* Right: Saved Forever Snapshots */}
      <aside className="xl:col-span-4 telemetry-panel flex flex-col">
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between">
          <span className="font-mono text-xs font-bold uppercase tracking-wider">
            SAVED_BOARDS ({snapshots.length})
          </span>
        </div>

        <div className="flex-1 p-3 space-y-2.5 max-h-[540px] overflow-y-auto">
          {snapshots.length === 0 ? (
            <div className="p-6 text-center border border-dashed border-[var(--border-subtle)] space-y-2">
              <FileText size={22} className="mx-auto text-[var(--text-muted)]" />
              <div className="font-mono text-xs text-[var(--text-secondary)]">
                NO_SAVED_BOARDS
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Click <strong>SAVE_FOREVER</strong> to archive the current typed blackboard so your group can reload it anytime.
              </p>
            </div>
          ) : (
            snapshots.map((snap) => (
              <div
                key={snap.id}
                className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[#FF4F00] transition-colors space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleLoadSnapshot(snap)}
                    className="text-left font-mono text-xs font-bold hover:text-[#FF4F00] truncate cursor-pointer flex-1"
                  >
                    {snap.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteSnap(snap)}
                    aria-label={`Delete ${snap.title}`}
                    className="text-[var(--text-muted)] hover:text-[#FF4F00] cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <p className="font-mono text-[11px] text-[var(--text-secondary)] line-clamp-2">
                  {snap.content}
                </p>
                <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
                  <span className="flex items-center gap-1.5 flex-wrap">
                    <CleanAvatarBadge user={snap.savedBy} size="xs" />
                    <span>{snap.savedBy.name}</span>
                    {isFounderEntity(snap.savedBy) && <FounderBadge compact />}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock size={10} />
                    {new Date(snap.savedBy.timestamp).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
      <ConfirmDialog
        open={Boolean(pendingDeleteSnap)}
        title="DELETE_SAVED_BOARD"
        message={`Delete archived blackboard "${pendingDeleteSnap?.title ?? ''}"?`}
        onCancel={() => setPendingDeleteSnap(null)}
        onConfirm={() => {
          if (pendingDeleteSnap) handleDeleteSnapshot(pendingDeleteSnap.id);
          setPendingDeleteSnap(null);
        }}
      />
    </motion.section>
  );
}
