const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "03-14" → "14 de marzo" */
export function formatBirthday(md: string): string {
  const [m, d] = md.split("-").map(Number);
  return `${d} de ${MONTHS[m - 1] ?? ""}`;
}

/** Días que faltan para el próximo cumpleaños (0 = hoy), según la fecha del dispositivo. */
export function daysUntilBirthday(md: string, now: Date): number {
  const [m, d] = md.split("-").map(Number);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), m - 1, d);
  if (next < today) next = new Date(now.getFullYear() + 1, m - 1, d);
  return Math.round((next.getTime() - today.getTime()) / 86400000);
}
