import { isOpenDay } from "./config";

// Les dates sont manipulées en "YYYY-MM-DD" (heure locale, jamais UTC).

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** Prochain jour d'ouverture à partir de `from` (inclus). */
export function nextOpenDay(from: Date): Date {
  let d = new Date(from);
  for (let i = 0; i < 14; i++) {
    if (isOpenDay(d)) return d;
    d = addDays(d, 1);
  }
  return from;
}

/** Jour d'ouverture suivant (dir = 1) ou précédent (dir = -1). */
export function stepOpenDay(from: Date, dir: 1 | -1): Date {
  let d = addDays(from, dir);
  for (let i = 0; i < 14; i++) {
    if (isOpenDay(d)) return d;
    d = addDays(d, dir);
  }
  return from;
}

export function formatLong(d: Date): string {
  const s = d.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
