// Configuration du salon – tout ce qui change selon les jours d'ouverture est ici.

export const SALON_NAME = "Atelier 9";

export const STYLISTS = [
  "Sandrine",
  "Alexia",
  "Melaine",
  "Isabelle",
  "Sarah",
  "Justine",
] as const;

export const SLOT_MINUTES = 15;

// Jours d'ouverture : 0 = dimanche, 1 = lundi … 5 = vendredi, 6 = samedi.
// Pour ouvrir un nouveau jour, ajoutez simplement une ligne ici
// (ex. samedi : 6: { start: "09:00", end: "18:00" }).
export const OPENING_HOURS: Record<number, { start: string; end: string }> = {
  5: { start: "09:00", end: "19:00" }, // vendredi
};

export function hhmmToMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function minToHHMM(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function isOpenDay(date: Date): boolean {
  return date.getDay() in OPENING_HOURS;
}

export function hoursFor(date: Date): { start: number; end: number } | null {
  const h = OPENING_HOURS[date.getDay()];
  return h ? { start: hhmmToMin(h.start), end: hhmmToMin(h.end) } : null;
}

// Suggestions proposées dans le champ « Prestation » (la saisie reste libre).
export const SERVICE_SUGGESTIONS = [
  "Coupe",
  "Brushing",
  "Couleur",
  "Mèches",
  "Balayage",
  "Patine",
  "Permanente",
  "Lissage",
  "Soin",
  "Chignon",
];
