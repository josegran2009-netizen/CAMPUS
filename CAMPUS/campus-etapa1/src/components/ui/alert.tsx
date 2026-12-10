import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/cn";

export function Alert({ tone = "error", children, className }: { tone?: "error" | "success"; children: React.ReactNode; className?: string }) {
  const Icon = tone === "error" ? AlertCircle : CheckCircle2;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm animate-fade-in",
        tone === "error" ? "bg-danger/10 text-danger ring-1 ring-inset ring-danger/25" : "bg-success/10 text-success ring-1 ring-inset ring-success/25",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
