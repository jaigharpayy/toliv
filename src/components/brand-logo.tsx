import { cn } from "@/lib/utils";

type BrandLogoProps = {
  /** sm: menus and footers · md: page headers */
  size?: "sm" | "md";
  /** Icon only, for collapsed navigation. */
  compact?: boolean;
  className?: string;
};

/** The single TOLIV mark used on every page. Wrap it in a link that carries the accessible name. */
export function BrandLogo({ size = "md", compact = false, className }: BrandLogoProps) {
  const px = size === "sm" ? 30 : 42;
  return (
    <span className={cn("brand-logo", `brand-logo--${size}`, className)}>
      <img
        className={compact ? "brand-logo-mark" : "brand-logo-wordmark"}
        src={compact ? "/favicon.png" : "/brand/toliv-logo.png"}
        alt={compact ? "" : "TOLIV"}
        width={compact ? px : 140}
        height={compact ? px : 52}
      />
    </span>
  );
}
