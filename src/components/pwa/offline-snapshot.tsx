"use client";

import { useEffect } from "react";
import type { ClassChange, ScheduleBlock, ScheduleException } from "@/lib/schedule/engine";

/** Dónde se guarda en el teléfono una copia del horario para verlo sin internet. */
export const OFFLINE_KEY = "campus:horario-offline";

export interface OfflineSnapshot {
  v: 1;
  firstName: string;
  blocks: ScheduleBlock[];
  exceptions: ScheduleException[];
  changes: ClassChange[];
  savedAt: string;
}

/** Guarda el horario en el dispositivo cada vez que se abre Inicio con internet. */
export function SaveOfflineSnapshot({ firstName, blocks, exceptions, changes }: Omit<OfflineSnapshot, "v" | "savedAt">) {
  useEffect(() => {
    try {
      const snap: OfflineSnapshot = { v: 1, firstName, blocks, exceptions, changes, savedAt: new Date().toISOString() };
      localStorage.setItem(OFFLINE_KEY, JSON.stringify(snap));
    } catch {
      // Modo privado o almacenamiento lleno: simplemente no hay copia sin conexión.
    }
  }, [firstName, blocks, exceptions, changes]);
  return null;
}

export function parseOfflineSnapshot(raw: string): OfflineSnapshot | null {
  try {
    if (!raw) return null;
    const snap = JSON.parse(raw) as OfflineSnapshot;
    return snap?.v === 1 && Array.isArray(snap.blocks) ? snap : null;
  } catch {
    return null;
  }
}

/** Borra la copia (al cerrar sesión, para que otra persona no vea tu horario). */
export function ClearOfflineSnapshot() {
  useEffect(() => {
    try {
      localStorage.removeItem(OFFLINE_KEY);
    } catch {
      /* nada que borrar */
    }
  }, []);
  return null;
}
