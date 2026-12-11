/** Orden natural: "Bachillerato 2" antes que "Bachillerato 10". */
export const naturalCompare = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
