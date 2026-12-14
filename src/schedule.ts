import { SLOT_MINUTES } from "./config";
import type { Appointment } from "./api";

export function endMin(a: { start_min: number; slots: number }): number {
  return a.start_min + a.slots * SLOT_MINUTES;
}

export function formatDuration(slots: number): string {
  const total = slots * SLOT_MINUTES;
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, "0")}`;
}

/** Vrai si [start, start+slots*15[ chevauche un rendez-vous de la même coiffeuse. */
export function hasConflict(
  all: Appointment[],
  stylist: string,
  start: number,
  slots: number,
  ignoreIds: Set<string>,
): boolean {
  const end = start + slots * SLOT_MINUTES;
  return all.some(
    (o) =>
      !ignoreIds.has(o.id) &&
      o.stylist === stylist &&
      o.start_min < end &&
      start < endMin(o),
  );
}

/**
 * Vérifie qu'un décalage est possible. Retourne un message d'erreur, ou null si OK.
 * `moved` = rendez-vous déplacés ensemble de `delta` minutes.
 */
export function checkShift(
  all: Appointment[],
  moved: Appointment[],
  delta: number,
  dayStart: number,
  dayEnd: number,
): string | null {
  const ids = new Set(moved.map((m) => m.id));
  for (const m of moved) {
    const s = m.start_min + delta;
    if (s < dayStart) return "Impossible : le rendez-vous sortirait des horaires d'ouverture (début).";
    if (s + m.slots * SLOT_MINUTES > dayEnd)
      return "Impossible : le rendez-vous dépasserait l'heure de fermeture.";
    if (hasConflict(all, m.stylist, s, m.slots, ids))
      return "Impossible : le décalage chevaucherait un autre rendez-vous.";
  }
  return null;
}
