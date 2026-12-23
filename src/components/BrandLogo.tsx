import { ShieldCheck } from 'lucide-react';

export function BrandLogo({
  light = false,
  size = 'md',
}: {
  light?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const iconBox =
    size === 'sm' ? 'h-7 w-7 rounded-lg' : size === 'lg' ? 'h-10 w-10 rounded-xl' : 'h-8 w-8 rounded-lg';
  const iconSize = size === 'sm' ? 15 : size === 'lg' ? 20 : 17;
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        className={`${iconBox} inline-flex items-center justify-center bg-[#6C3CE9] text-white shrink-0`}
      >
        <ShieldCheck size={iconSize} strokeWidth={2.2} />
      </span>
      <span
        className={`${textSize} font-bold tracking-tight ${light ? 'text-white' : 'text-[#17152B]'}`}
        style={{ fontFamily: 'var(--font-display)' }}
      >
        SafeHer
      </span>
    </span>
  );
}
