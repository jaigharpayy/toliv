import { cn } from '@/lib/utils';

type BrandLogoProps = {
  /** sm: menus and footers · md: page headers */
  size?: 'sm' | 'md';
  /** Icon only, for collapsed navigation. */
  compact?: boolean;
  className?: string;
};

/** The single TOLIV mark used on every page. Wrap it in a link that carries the accessible name. */
export function BrandLogo({ size = 'md', compact = false, className }: BrandLogoProps) {
  const px = size === 'sm' ? 28 : 36;
  return (
    <span className={cn('brand-logo', `brand-logo--${size}`, className)}>
      <img src="/favicon.svg" alt="" width={px} height={px} />
      {!compact && <span className="brand-logo-text">TOLIV<span className="brand-logo-dot">.</span></span>}
    </span>
  );
}
