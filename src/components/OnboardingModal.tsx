import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types';
import { AVATAR_COLORS, AVATAR_ICONS } from '../constants/avatars';
import {
  createUniqueId,
  isFounderEntity,
  loadFounderToken,
  loginMemberWithPassword,
  normalizeMemberName,
  registerMemberWithPassword,
  removeMemberAsFounder,
  updateMemberProfileCloud,
} from '../services/storage';
import { CleanAvatarBadge, FounderBadge } from './AvatarBadge';

interface OnboardingModalProps {
  open: boolean;
  canClose: boolean;
  passkey: string;
  existingMembers: UserProfile[];
  currentUser: UserProfile | null;
  onAuthenticated: (
    user: UserProfile,
    updatedMembers?: UserProfile[],
    message?: string
  ) => void;
  onMembersUpdated?: (
    updatedMembers: UserProfile[],
    removedId: string,
    message?: string
  ) => void;
  onSignOut?: () => void;
  onClose: () => void;
}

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
  passkey,
  existingMembers,
  currentUser,
  onAuthenticated,
  onMembersUpdated,
  onSignOut,
  onClose,
}: OnboardingModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<'auth' | 'crew' | 'edit'>(
    currentUser ? 'crew' : 'auth'
  );

  // Auth (Login or Create Account) fields
  const [nameInput, setNameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [roleInput, setRoleInput] = useState('CS Student');
  const [avatarType, setAvatarType] = useState<'icon' | 'image'>('icon');
  const [avatarValue, setAvatarValue] = useState('rocket');
  const [color, setColor] = useState(AVATAR_COLORS[0]);

  // Crew quick-switch password prompt & Founder removal
  const [selectedCrewId, setSelectedCrewId] = useState<string | null>(null);
  const [crewPassword, setCrewPassword] = useState('');
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);
  const [founderPwdForRemove, setFounderPwdForRemove] = useState('');
  const [needsFounderPwd, setNeedsFounderPwd] = useState(false);

  // Edit current profile fields
  const [editName, setEditName] = useState(currentUser?.name ?? '');
  const [editRole, setEditRole] = useState(currentUser?.role ?? 'CS Student');
  const [editAvatarType, setEditAvatarType] = useState<'icon' | 'image'>(
    currentUser?.avatarType ?? 'icon'
  );
  const [editAvatarValue, setEditAvatarValue] = useState(
    currentUser?.avatarValue ?? 'terminal'
  );
  const [editColor, setEditColor] = useState(
    currentUser?.color ?? AVATAR_COLORS[0]
  );
  const [currentPwdForEdit, setCurrentPwdForEdit] = useState('');
  const [newPwdForEdit, setNewPwdForEdit] = useState('');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const matchedExisting = useMemo(() => {
    const norm = normalizeMemberName(nameInput);
    if (!norm) return null;
    return (
      existingMembers.find((m) => normalizeMemberName(m.name) === norm) ?? null
    );
  }, [nameInput, existingMembers]);

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'auth' | 'edit'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressAvatarImage(file);
      if (target === 'edit') {
        setEditAvatarType('image');
        setEditAvatarValue(compressed);
      } else {
        setAvatarType('image');
        setAvatarValue(compressed);
      }
      setError('');
    } catch {
      setError('Could not process image. Try a JPG or PNG.');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const trimmed = nameInput.trim();
    if (trimmed.length < 2) {
      setError('Enter your name (at least 2 characters).');
      return;
    }
    if (passwordInput.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      if (matchedExisting) {
        const res = await loginMemberWithPassword(
          passkey,
          trimmed,
          passwordInput,
          existingMembers
        );
        if (!res.ok || !res.member) {
          setError(res.error || 'Wrong password for this name.');
          return;
        }
        onAuthenticated(
          res.member,
          res.members,
          res.passwordClaimed
            ? `Password set & signed in as ${res.member.name}`
            : `Signed in as ${res.member.name}`
        );
      } else {
        const newProfile: UserProfile = {
          id: createUniqueId('user'),
          name: trimmed,
          role: roleInput.trim() || 'Group Member',
          avatarType,
          avatarValue,
          color,
          joinedAt: new Date().toISOString(),
          isFounder: false,
        };
        const res = await registerMemberWithPassword(
          passkey,
          newProfile,
          passwordInput,
          existingMembers
        );
        if (!res.ok || !res.member) {
          setError(res.error || 'Could not create account.');
          return;
        }
        onAuthenticated(
          res.member,
          res.members,
          `Account created — welcome, ${res.member.name}!`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCrewLoginSubmit = async (
    e: React.FormEvent,
    member: UserProfile
  ) => {
    e.preventDefault();
    if (busy) return;
    if (crewPassword.length < 4) {
      setError('Enter a password of at least 4 characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await loginMemberWithPassword(
        passkey,
        member.name,
        crewPassword,
        existingMembers
      );
      if (!res.ok || !res.member) {
        setError(res.error || `Wrong password for ${member.name}.`);
        return;
      }
      onAuthenticated(
        res.member,
        res.members,
        res.passwordClaimed
          ? `Password locked & signed in as ${res.member.name}`
          : `Switched to ${res.member.name}`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || busy) return;
    if (editName.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (newPwdForEdit && newPwdForEdit.length < 4) {
      setError('New password must be at least 4 characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await updateMemberProfileCloud(
        passkey,
        {
          ...currentUser,
          name: isFounderEntity(currentUser) ? 'Ismail' : editName.trim(),
          role: editRole.trim() || 'Group Member',
          avatarType: editAvatarType,
          avatarValue: editAvatarValue,
          color: editColor,
          ...(newPwdForEdit
            ? {
                currentPassword: currentPwdForEdit,
                newPassword: newPwdForEdit,
              }
            : {}),
        },
        existingMembers
      );
      if (!res.ok || !res.member) {
        setError(res.error || 'Could not update profile.');
        return;
      }
      onAuthenticated(res.member, res.members, 'Profile updated');
    } finally {
      setBusy(false);
    }
  };

  const isCurrentFounder = isFounderEntity(currentUser);

  const handleConfirmRemoveMember = async (
    e: React.FormEvent,
    member: UserProfile
  ) => {
    e.preventDefault();
    if (!isCurrentFounder || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await removeMemberAsFounder(
        passkey,
        member.id,
        existingMembers,
        founderPwdForRemove || undefined
      );
      if (!res.ok || !res.members) {
        if (res.needsFounderPassword) setNeedsFounderPwd(true);
        setError(res.error || `Could not remove ${member.name}.`);
        return;
      }
      setPendingRemoveId(null);
      setFounderPwdForRemove('');
      setNeedsFounderPwd(false);
      onMembersUpdated?.(
        res.members,
        member.id,
        `Removed ${member.name} from BroCode 108`
      );
    } finally {
      setBusy(false);
    }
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
        className="w-[min(94vw,540px)] max-h-[90dvh] flex flex-col telemetry-panel telemetry-reticle shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1
              id="onboarding-title"
              className="font-mono text-sm sm:text-base font-bold uppercase tracking-wider"
            >
              {currentUser ? 'CREW_ACCOUNT // SWITCH' : 'CREW_LOGIN // BROCODE'}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Sign in with your unique name & personal password across any PC or lab computer.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {currentUser && onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out on this browser"
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--border-subtle)] hover:border-[#FF4F00] text-[var(--text-secondary)] hover:text-[#FF4F00] font-mono text-[11px] cursor-pointer"
              >
                <LogOut size={12} />
                SIGN OUT
              </button>
            )}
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
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Tabs */}
          <div
            className={`grid gap-2 ${
              currentUser ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setTab('auth');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2.5 border font-mono text-[11px] font-semibold cursor-pointer ${
                tab === 'auth'
                  ? 'border-[#FF4F00] bg-[#FF4F00]/10 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <UserPlus size={13} />
              {currentUser ? 'LOGIN / NEW' : 'SIGN IN / NEW'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('crew');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2.5 border font-mono text-[11px] font-semibold cursor-pointer ${
                tab === 'crew'
                  ? 'border-[#FF4F00] bg-[#FF4F00]/10 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <Users size={13} />
              CREW ({existingMembers.length})
            </button>
            {currentUser && (
              <button
                type="button"
                onClick={() => {
                  setTab('edit');
                  setError('');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 border font-mono text-[11px] font-semibold cursor-pointer ${
                  tab === 'edit'
                    ? 'border-[#FF4F00] bg-[#FF4F00]/10 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                <UserCheck size={13} />
                MY PROFILE
              </button>
            )}
          </div>

          {error && (
            <div className="p-2.5 border border-[#FF4F00] bg-[#FF4F00]/10 font-mono text-xs text-[#FF4F00]">
              {error}
            </div>
          )}

          {tab === 'crew' ? (
            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
              {existingMembers.map((member) => {
                const isCurrent = currentUser?.id === member.id;
                const isSelected = selectedCrewId === member.id;
                const isRemoving = pendingRemoveId === member.id;
                const founder = isFounderEntity(member);
                const canRemove = isCurrentFounder && !founder && !isCurrent;
                return (
                  <div
                    key={member.id}
                    className={`border bg-[var(--bg-canvas)] transition-colors ${
                      isSelected || isRemoving
                        ? 'border-[#FF4F00]'
                        : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 pr-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (isCurrent) return;
                          setPendingRemoveId(null);
                          setSelectedCrewId(isSelected ? null : member.id);
                          setCrewPassword('');
                          setError('');
                        }}
                        className="flex-1 min-w-0 flex items-center justify-between p-3 cursor-pointer text-left gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <CleanAvatarBadge user={member} size="md" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-sm truncate">
                                {member.name}
                              </span>
                              {founder && <FounderBadge />}
                            </div>
                            <div className="font-mono text-[11px] text-[var(--text-secondary)] truncate">
                              {member.role}
                            </div>
                          </div>
                        </div>
                        {isCurrent ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 border border-[#35D07F]/40 text-[#35D07F] shrink-0">
                            <Check size={11} /> ACTIVE
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0">
                            <Lock size={10} />
                            {member.hasPassword ? 'PASSWORD' : 'CLAIM'}
                          </span>
                        )}
                      </button>

                      {canRemove && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCrewId(null);
                            setPendingRemoveId(isRemoving ? null : member.id);
                            setFounderPwdForRemove('');
                            setNeedsFounderPwd(!loadFounderToken());
                            setError('');
                          }}
                          title={`Remove ${member.name} from room`}
                          aria-label={`Remove ${member.name}`}
                          className={`inline-flex items-center gap-1 px-2 py-1 border font-mono text-[10px] font-bold transition-colors cursor-pointer shrink-0 ${
                            isRemoving
                              ? 'border-[#FF4F00] bg-[#FF4F00] text-white'
                              : 'border-[#FF4F00]/40 text-[#FF4F00] hover:bg-[#FF4F00]/12'
                          }`}
                        >
                          <UserMinus size={11} />
                          REMOVE
                        </button>
                      )}
                    </div>

                    {isSelected && !isCurrent && (
                      <form
                        onSubmit={(e) => handleCrewLoginSubmit(e, member)}
                        className="px-3 pb-3 pt-2 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row gap-2"
                      >
                        <input
                          type="password"
                          autoFocus
                          required
                          value={crewPassword}
                          onChange={(e) => setCrewPassword(e.target.value)}
                          placeholder={
                            member.hasPassword
                              ? `Enter ${member.name}'s password`
                              : `Create password to protect ${member.name}`
                          }
                          className="flex-1 px-3 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-strong)] focus:border-[#FF4F00] focus:outline-none text-xs font-mono"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-3.5 py-1.5 bg-[#FF4F00] hover:bg-[#e04600] disabled:opacity-50 text-white font-mono text-xs font-bold cursor-pointer shrink-0"
                        >
                          {busy ? 'CHECKING...' : 'VERIFY & LOGIN'}
                        </button>
                      </form>
                    )}

                    {isRemoving && canRemove && (
                      <form
                        onSubmit={(e) => handleConfirmRemoveMember(e, member)}
                        className="px-3 pb-3 pt-2.5 border-t border-[#FF4F00]/40 bg-[#FF4F00]/6 space-y-2"
                      >
                        <div className="font-mono text-[11px] text-[#FF4F00] font-semibold">
                          Remove {member.name} from BroCode 108? Their active session will be signed out.
                        </div>
                        {(needsFounderPwd || !loadFounderToken()) && (
                          <input
                            type="password"
                            required
                            value={founderPwdForRemove}
                            onChange={(e) => setFounderPwdForRemove(e.target.value)}
                            placeholder="Verify Ismail's Founder password..."
                            className="w-full px-3 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-strong)] focus:border-[#FF4F00] focus:outline-none text-xs font-mono"
                          />
                        )}
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPendingRemoveId(null);
                              setError('');
                            }}
                            className="px-3 py-1 border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-secondary)] cursor-pointer"
                          >
                            CANCEL
                          </button>
                          <button
                            type="submit"
                            disabled={busy}
                            className="px-3 py-1 bg-[#FF4F00] hover:bg-[#e04600] disabled:opacity-50 text-white font-mono text-[11px] font-bold cursor-pointer"
                          >
                            {busy ? 'REMOVING...' : 'CONFIRM REMOVE'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          ) : tab === 'edit' && currentUser ? (
            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="flex items-center gap-4 p-3.5 bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <CleanAvatarBadge
                  user={{
                    name: editName || currentUser.name,
                    avatarType: editAvatarType,
                    avatarValue: editAvatarValue,
                    color: editColor,
                  }}
                  size="lg"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-sm truncate">
                      {editName.trim() || currentUser.name}
                    </span>
                    {isCurrentFounder && <FounderBadge />}
                  </div>
                  <div className="font-mono text-[11px] text-[var(--text-secondary)] truncate">
                    {editRole.trim() || 'Group Member'}
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[#FF4F00] font-mono text-[11px] cursor-pointer">
                  <Upload size={12} />
                  UPLOAD PFP
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, 'edit')}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                    USER NAME *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isCurrentFounder}
                    value={isCurrentFounder ? 'Ismail' : editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                    ROLE / TAG
                  </label>
                  <input
                    type="text"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentUser.hasPassword && (
                  <div>
                    <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                      CURRENT PASSWORD (TO CHANGE)
                    </label>
                    <input
                      type="password"
                      value={currentPwdForEdit}
                      onChange={(e) => setCurrentPwdForEdit(e.target.value)}
                      placeholder="Current password"
                      className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-xs font-mono"
                    />
                  </div>
                )}
                <div className={currentUser.hasPassword ? '' : 'sm:col-span-2'}>
                  <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                    {currentUser.hasPassword ? 'NEW PASSWORD (OPTIONAL)' : 'SET PASSWORD (MIN 4 CHARS)'}
                  </label>
                  <input
                    type="password"
                    value={newPwdForEdit}
                    onChange={(e) => setNewPwdForEdit(e.target.value)}
                    placeholder={
                      currentUser.hasPassword
                        ? 'Leave blank to keep current password'
                        : 'Protect your account across all PCs'
                    }
                    className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-2">
                  AVATAR ICON
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {AVATAR_ICONS.map(({ id, label, Icon }) => {
                    const selected =
                      editAvatarType === 'icon' && editAvatarValue === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        title={label}
                        onClick={() => {
                          setEditAvatarType('icon');
                          setEditAvatarValue(id);
                        }}
                        className={`h-9 flex items-center justify-center border transition-colors cursor-pointer ${
                          selected
                            ? ''
                            : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)]'
                        }`}
                        style={
                          selected
                            ? {
                                backgroundColor: `${editColor}22`,
                                borderColor: editColor,
                                color: editColor,
                              }
                            : undefined
                        }
                      >
                        <Icon size={16} />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select color ${c}`}
                    onClick={() => setEditColor(c)}
                    className={`w-7 h-7 rounded-full transition-transform cursor-pointer flex items-center justify-center ${
                      editColor === c
                        ? 'scale-110 ring-2 ring-offset-2 ring-[var(--text-primary)]'
                        : ''
                    }`}
                    style={{ backgroundColor: c }}
                  >
                    {editColor === c && <Check size={13} className="text-white" />}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 font-mono text-xs font-bold text-white bg-[#FF4F00] hover:bg-[#e04600] disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'SAVING...' : 'SAVE_PROFILE'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {/* Name / User ID + Live Uniqueness Check */}
              <div>
                <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                  USER NAME / ID *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    setError('');
                  }}
                  placeholder="Enter your name (e.g., Ismail or Rahul)"
                  className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-strong)] focus:border-[#FF4F00] focus:outline-none text-sm"
                />

                {matchedExisting ? (
                  <div className="mt-2 p-2.5 border border-[#FF4F00]/45 bg-[#FF4F00]/8 flex items-center gap-3">
                    <CleanAvatarBadge user={matchedExisting} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap text-xs font-semibold">
                        <span>{matchedExisting.name}</span>
                        {isFounderEntity(matchedExisting) && <FounderBadge compact />}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {matchedExisting.hasPassword
                          ? `Account already exists — enter ${matchedExisting.name}'s password to log in.`
                          : `Existing profile found — set a password below to lock & sign in.`}
                      </p>
                    </div>
                  </div>
                ) : nameInput.trim().length >= 2 ? (
                  <p className="mt-1.5 font-mono text-[11px] text-[#35D07F]">
                    ✓ New crew name available — create a password to register
                  </p>
                ) : null}
              </div>

              {/* Password Field (Required for BOTH Existing Login & New Registration) */}
              <div>
                <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1">
                  {matchedExisting
                    ? matchedExisting.hasPassword
                      ? `PASSWORD FOR ${matchedExisting.name.toUpperCase()} *`
                      : `SET PASSWORD FOR ${matchedExisting.name.toUpperCase()} *`
                    : 'CREATE ACCOUNT PASSWORD (MIN 4 CHARS) *'}
                </label>
                <div className="flex items-center gap-2 px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-strong)] focus-within:border-[#FF4F00]">
                  <Lock size={14} className="text-[#FF4F00] shrink-0" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      setError('');
                    }}
                    placeholder={
                      matchedExisting
                        ? 'Enter your saved password...'
                        : 'Choose a password to protect your name...'
                    }
                    className="flex-1 bg-transparent text-sm font-mono focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {/* Avatar / Role Creation Fields (shown ONLY when creating a brand new user) */}
              {!matchedExisting && (
                <>
                  <div className="flex items-center gap-4 p-3 bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                    <CleanAvatarBadge
                      user={{
                        name: nameInput || 'You',
                        avatarType,
                        avatarValue,
                        color,
                      }}
                      size="md"
                    />
                    <div className="flex-1 min-w-0">
                      <input
                        type="text"
                        value={roleInput}
                        onChange={(e) => setRoleInput(e.target.value)}
                        placeholder="Role / Tag (e.g. Lab & Code Lead)"
                        className="w-full px-2.5 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-xs"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[#FF4F00] font-mono text-[11px] cursor-pointer shrink-0">
                      <Upload size={12} />
                      PFP
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleImageUpload(e, 'auth')}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block font-mono text-[11px] text-[var(--text-secondary)] mb-1.5">
                      PICK AVATAR ICON & COLOR
                    </label>
                    <div className="grid grid-cols-6 gap-2 mb-3">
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
                            className={`h-9 flex items-center justify-center border transition-colors cursor-pointer ${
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
                            <Icon size={16} />
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {AVATAR_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Select color ${c}`}
                          onClick={() => setColor(c)}
                          className={`w-6 h-6 rounded-full transition-transform cursor-pointer flex items-center justify-center ${
                            color === c
                              ? 'scale-110 ring-2 ring-offset-2 ring-[var(--text-primary)]'
                              : ''
                          }`}
                          style={{ backgroundColor: c }}
                        >
                          {color === c && <Check size={12} className="text-white" />}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 font-mono text-xs font-bold text-white bg-[#FF4F00] hover:bg-[#e04600] disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? 'VERIFYING...'
                  : matchedExisting
                    ? `LOG IN AS ${matchedExisting.name.toUpperCase()}`
                    : 'CREATE ACCOUNT & ENTER'}
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </dialog>
  );
}
