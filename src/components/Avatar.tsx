import { getInitials } from '../utils/chatLogic';

interface AvatarProps {
  name: string;
  color: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isOnline?: boolean;
  isSystem?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-base',
};

export function Avatar({ name, color, size = 'md', isOnline, isSystem }: AvatarProps) {
  return (
    <div className="relative shrink-0 inline-flex">
      <div
        className={`${SIZE_CLASSES[size]} rounded-full font-semibold text-white flex items-center justify-center select-none tracking-tight`}
        style={{
          backgroundColor: isSystem ? '#1E293B' : color,
        }}
        aria-hidden="true"
      >
        {isSystem ? 'LN' : getInitials(name)}
      </div>
      {isOnline && (
        <span
          className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-sidebar"
          title="Connected on LAN"
        />
      )}
    </div>
  );
}
