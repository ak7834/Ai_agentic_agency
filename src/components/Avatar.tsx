import { useState } from 'react';

interface AvatarProps {
  name: string;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tone?: 'slate' | 'blue' | 'emerald' | 'amber';
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
};

const TONE_CLASSES: Record<NonNullable<AvatarProps['tone']>, string> = {
  slate: 'bg-slate-800 text-slate-100',
  blue: 'bg-blue-900 text-blue-100',
  emerald: 'bg-emerald-900 text-emerald-100',
  amber: 'bg-amber-900 text-amber-100',
};

export function Avatar({ name, avatarUrl, size = 'sm', tone = 'slate' }: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-md object-cover border border-slate-200 shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]} rounded-md flex items-center justify-center font-display font-semibold tracking-tight shrink-0`}
    >
      {initials || 'TI'}
    </div>
  );
}
