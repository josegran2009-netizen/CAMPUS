/** Se muestra al instante al cambiar de sección mientras llegan los datos. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Cargando">
      <div className="flex flex-col gap-2">
        <div className="h-3.5 w-28 animate-pulse rounded-full bg-ink-800" />
        <div className="h-8 w-48 animate-pulse rounded-xl bg-ink-800" />
      </div>
      <div className="h-12 animate-pulse rounded-2xl bg-ink-800/80" />
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3 rounded-2xl bg-ink-800/60 p-3.5" style={{ opacity: 1 - i * 0.18 }}>
            <div className="size-11 shrink-0 animate-pulse rounded-full bg-ink-700" />
            <div className="flex flex-1 flex-col gap-2">
              <div className="h-3.5 w-2/5 animate-pulse rounded-full bg-ink-700" />
              <div className="h-3 w-3/5 animate-pulse rounded-full bg-ink-700/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
