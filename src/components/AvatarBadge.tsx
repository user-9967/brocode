import { ShieldCheck, Terminal } from 'lucide-react';
import { AVATAR_ICONS } from '../constants/avatars';
import { isFounderEntity } from '../services/storage';
import type { AuthorStamp, UserProfile } from '../types';

interface AvatarBadgeProps {
  user: Pick<UserProfile | AuthorStamp, 'name' | 'avatarType' | 'avatarValue' | 'color'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function FounderBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full border border-[#FF4F00]/45 bg-[#FF4F00]/12 font-mono font-bold uppercase tracking-wider text-[#FF4F00] shrink-0 ${
        compact ? 'px-1.5 py-0 text-[9px]' : 'px-2 py-0.5 text-[10px]'
      }`}
    >
      <ShieldCheck size={compact ? 9 : 10} />
      Founder
    </span>
  );
}

export function AvatarIconRender({
  iconId,
  size,
}: {
  iconId: string;
  size: number;
}) {
  const found = AVATAR_ICONS.find((i) => i.id === iconId);
  const IconComp = found?.Icon ?? Terminal;
  return <IconComp size={size} strokeWidth={2.2} />;
}

export function CleanAvatarBadge({ user, size = 'sm' }: AvatarBadgeProps) {
  const sizeClasses = {
    xs: 'w-5 h-5',
    sm: 'w-7 h-7',
    md: 'w-10 h-10',
    lg: 'w-14 h-14',
  }[size];

  const iconSize = {
    xs: 11,
    sm: 14,
    md: 18,
    lg: 24,
  }[size];

  return (
    <div
      className={`${sizeClasses} rounded-full flex items-center justify-center shrink-0 overflow-hidden select-none`}
      style={{
        backgroundColor: `${user.color}20`,
        border: `2px solid ${user.color}`,
        color: user.color,
      }}
      title={user.name}
    >
      {user.avatarType === 'image' && user.avatarValue ? (
        <img src={user.avatarValue} alt={user.name} className="w-full h-full object-cover" />
      ) : (
        <AvatarIconRender iconId={user.avatarValue} size={iconSize} />
      )}
    </div>
  );
}

export function AuthorChip({
  stamp,
  prefix,
}: {
  stamp: AuthorStamp;
  prefix?: string;
}) {
  const dateLabel = new Date(stamp.timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  const founder = isFounderEntity(stamp);
  return (
    <div className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] min-w-0">
      <CleanAvatarBadge user={stamp} size="xs" />
      <span className="truncate max-w-[120px] font-medium text-[var(--text-primary)]">
        {prefix ? `${prefix} ` : ''}
        {stamp.name}
      </span>
      {founder && <FounderBadge compact />}
      <span className="text-[var(--text-muted)] shrink-0">• {dateLabel}</span>
    </div>
  );
}
