import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Lock, Upload, UserPlus, Users, X } from 'lucide-react';
import type { UserProfile } from '../types';
import { AVATAR_COLORS, AVATAR_ICONS } from '../constants/avatars';
import { CleanAvatarBadge } from './AvatarBadge';

interface OnboardingModalProps {
  open: boolean;
  canClose: boolean;
  groupCode: string;
  existingMembers: UserProfile[];
  currentUser: UserProfile | null;
  onSelectExisting: (user: UserProfile) => void;
  onCreateOrUpdateUser: (user: UserProfile) => void;
  onClose: () => void;
}

/**
 * Resizes uploaded PFP image to <= 128x128 JPEG so it stays under ~15 KB
 * for fast multi-user sync and localStorage/Firestore safety.
 */
function compressAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 128;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Invalid image file'));
    };
    img.src = url;
  });
}

export function OnboardingModal({
  open,
  canClose,
  groupCode,
  existingMembers,
  currentUser,
  onSelectExisting,
  onCreateOrUpdateUser,
  onClose,
}: OnboardingModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<'new' | 'switch'>('new');
  const [name, setName] = useState(currentUser?.name ?? '');
  const [role, setRole] = useState(currentUser?.role ?? 'CS Student');
  const [passcode, setPasscode] = useState(currentUser ? groupCode : '');
  const [passError, setPassError] = useState('');
  const [avatarType, setAvatarType] = useState<'icon' | 'image'>(
    currentUser?.avatarType ?? 'icon'
  );
  const [avatarValue, setAvatarValue] = useState(currentUser?.avatarValue ?? 'rocket');
  const [color, setColor] = useState(currentUser?.color ?? AVATAR_COLORS[0]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressAvatarImage(file);
      setAvatarType('image');
      setAvatarValue(compressed);
    } catch {
      setPassError('Could not process image. Try a JPG or PNG.');
    }
  };

  const verifyPasscode = (): boolean => {
    if (!groupCode) return true;
    if (currentUser && passcode.trim() === '') return true;
    if (passcode.trim().toUpperCase() !== groupCode.trim().toUpperCase()) {
      setPassError('ACCESS_DENIED // Incorrect group passcode.');
      return false;
    }
    setPassError('');
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (!currentUser && !verifyPasscode()) return;
    const profile: UserProfile = {
      id: currentUser?.id ?? `user-${Date.now().toString(36)}`,
      name: name.trim(),
      role: role.trim() || 'Group Member',
      avatarType,
      avatarValue,
      color,
      joinedAt: currentUser?.joinedAt ?? new Date().toISOString(),
    };
    onCreateOrUpdateUser(profile);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="onboarding-title"
      onCancel={(e) => {
        if (!canClose) e.preventDefault();
        else onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-[min(94vw,540px)] telemetry-panel telemetry-reticle shadow-2xl p-6 relative overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h1 id="onboarding-title" className="font-mono text-base font-bold uppercase tracking-wider">
              {currentUser ? 'CREW_PROFILE // SWITCH' : 'CREW_ONBOARDING // BROCODE'}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Select your PFP or icon so every note, code snippet, and blackboard edit is attributed to you.
            </p>
          </div>
          {canClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile dialog"
              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {existingMembers.length > 0 && (
          <div className="grid grid-cols-2 gap-2 mb-5">
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`flex items-center justify-center gap-2 py-2 px-3 border font-mono text-xs font-semibold cursor-pointer ${
                tab === 'new'
                  ? 'border-[#FF4F00] bg-[#FF4F00]/10 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <UserPlus size={14} />
              {currentUser ? 'EDIT_PROFILE' : 'NEW_MEMBER'}
            </button>
            <button
              type="button"
              onClick={() => setTab('switch')}
              className={`flex items-center justify-center gap-2 py-2 px-3 border font-mono text-xs font-semibold cursor-pointer ${
                tab === 'switch'
                  ? 'border-[#FF4F00] bg-[#FF4F00]/10 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <Users size={14} />
              SWITCH_CREW ({existingMembers.length})
            </button>
          </div>
        )}

        {tab === 'switch' ? (
          <div className="space-y-3">
            {!currentUser && (
              <div>
                <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                  GROUP PASSCODE (REQUIRED TO SWITCH)
                </label>
                <div className="flex items-center gap-2 px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  <Lock size={13} className="text-[var(--text-muted)]" />
                  <input
                    type="password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter group passcode"
                    className="flex-1 bg-transparent text-xs font-mono focus:outline-none"
                  />
                </div>
                {passError && <p className="text-xs text-[#FF4F00] mt-1">{passError}</p>}
              </div>
            )}

            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
              {existingMembers.map((member) => {
                const isCurrent = currentUser?.id === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      if (!currentUser && !verifyPasscode()) return;
                      onSelectExisting(member);
                    }}
                    className="w-full flex items-center justify-between p-3 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[#FF4F00] transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3">
                      <CleanAvatarBadge user={member} size="md" />
                      <div>
                        <div className="font-semibold text-sm">{member.name}</div>
                        <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                          {member.role}
                        </div>
                      </div>
                    </div>
                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 border border-[#35D07F]/40 text-[#35D07F]">
                        <Check size={11} /> ACTIVE
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Live Preview */}
            <div className="flex items-center gap-4 p-3.5 bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
              <CleanAvatarBadge
                user={{
                  name: name || 'You',
                  avatarType,
                  avatarValue,
                  color,
                }}
                size="lg"
              />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm truncate">
                  {name.trim() || 'Your Display Name'}
                </div>
                <div className="font-mono text-[11px] text-[var(--text-secondary)] truncate">
                  {role.trim() || 'Group Member'}
                </div>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[#FF4F00] font-mono text-[11px] cursor-pointer">
                <Upload size={12} />
                UPLOAD PFP
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                  YOUR NAME *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Ismail"
                  className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                  ROLE / TAG
                </label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g., Lab & Code Lead"
                  className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
                />
              </div>
            </div>

            {!currentUser && (
              <div>
                <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                  GROUP PASSCODE *
                </label>
                <input
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={`Enter passcode (default: ${groupCode})`}
                  className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm font-mono"
                />
                {passError && <p className="text-xs text-[#FF4F00] mt-1">{passError}</p>}
              </div>
            )}

            {/* Icon Picker */}
            <div>
              <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-2">
                OR PICK AN AVATAR ICON
              </label>
              <div className="grid grid-cols-6 gap-2">
                {AVATAR_ICONS.map(({ id, label, Icon }) => {
                  const selected = avatarType === 'icon' && avatarValue === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      title={label}
                      onClick={() => {
                        setAvatarType('icon');
                        setAvatarValue(id);
                      }}
                      className={`h-10 flex items-center justify-center border transition-colors cursor-pointer ${
                        selected
                          ? ''
                          : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)]'
                      }`}
                      style={
                        selected
                          ? {
                              backgroundColor: `${color}22`,
                              borderColor: color,
                              color,
                            }
                          : undefined
                      }
                    >
                      <Icon size={17} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Picker */}
            <div>
              <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-2">
                SIGNATURE COLOR
              </label>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select color ${c}`}
                    onClick={() => setColor(c)}
                    className={`w-7 h-7 rounded-full transition-transform cursor-pointer flex items-center justify-center ${
                      color === c ? 'scale-110 ring-2 ring-offset-2 ring-[var(--text-primary)]' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  >
                    {color === c && <Check size={13} className="text-white" />}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 font-mono text-xs font-bold text-white bg-[#FF4F00] hover:bg-[#e04600] cursor-pointer"
            >
              {currentUser ? 'SAVE_PROFILE' : 'ENTER_MISSION_VAULT'}
            </button>
          </form>
        )}
      </motion.div>
    </dialog>
  );
}
