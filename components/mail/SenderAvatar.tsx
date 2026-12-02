import Avatar from '@/components/topbar/Avatar';
import { getAvatarBgColor } from '@/utils/avatarColor';
import clsx from 'clsx';

const SIZES = {
  md: 'h-10 w-10 text-sm',
  lg: 'h-11 w-11 text-base',
};

type SenderAvatarProps = {
  name: string;
  size?: keyof typeof SIZES;
  src?: string;
};

export default function SenderAvatar({ name, size = 'md', src }: SenderAvatarProps) {
  if (src !== undefined) {
    return (
      <Avatar
        src={src}
        alt={name}
        className={clsx('shrink-0', SIZES[size])}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={clsx(
        'flex shrink-0 items-center justify-center rounded-full font-semibold text-zinc-800',
        SIZES[size],
      )}
      style={{ backgroundColor: getAvatarBgColor(name) }}
    >
      {name.charAt(0).toUpperCase() || '?'}
    </span>
  );
}
