import { cn } from "@/lib/cn";

/** Isotipo original de CAMPUS: una "C" formada por un anillo de progreso con un punto de tiempo. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="campus-g" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9A85FF" />
          <stop offset="1" stopColor="#4F46E5" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="#0B1023" />
      <path d="M44.5 21.5A16 16 0 1 0 44.5 42.5" fill="none" stroke="url(#campus-g)" strokeWidth="7" strokeLinecap="round" />
      <circle cx="46" cy="32" r="4.5" fill="#22D3EE" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={30} />
      <span className="text-[17px] font-semibold tracking-[0.18em] text-fg">CAMPUS</span>
    </span>
  );
}
