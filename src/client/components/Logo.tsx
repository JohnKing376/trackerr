import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#6D5EF5" />
      <g fill="#fff">
        <rect x="7" y="18" width="4" height="7" rx="1" opacity=".55" />
        <rect x="14" y="13" width="4" height="12" rx="1" opacity=".8" />
        <rect x="21" y="7" width="4" height="18" rx="1" />
      </g>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 text-[17px] font-semibold tracking-tight text-ink", className)}>
      <LogoMark />
      Trackerr
    </span>
  );
}
