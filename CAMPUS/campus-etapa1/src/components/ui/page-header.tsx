export function PageHeader({ eyebrow, title, action }: { eyebrow?: React.ReactNode; title: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4 animate-fade-up">
      <div>
        {eyebrow && <p className="text-[13px] font-medium first-letter:uppercase text-muted">{eyebrow}</p>}
        <h1 className="mt-0.5 text-[28px] font-semibold leading-tight tracking-tight">{title}</h1>
      </div>
      {action}
    </header>
  );
}
