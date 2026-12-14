import { supabase } from "./supabase";

export interface Appointment {
  id: string;
  date: string; // YYYY-MM-DD
  start_min: number;
  slots: number;
  stylist: string;
  last_name: string;
  first_name: string;
  phone: string;
  email: string | null;
  service: string | null;
}

export type AppointmentInput = Omit<Appointment, "id">;

function friendlyError(message: string): string {
  if (message.includes("no_overlap")) {
    return "Ce créneau est déjà occupé pour cette coiffeuse.";
  }
  return message;
}

export async function listAppointments(date: string): Promise<Appointment[]> {
  const { data, error } = await supabase
    .from("appointments")
    .select("*")
    .eq("date", date)
    .order("start_min");
  if (error) throw new Error(friendlyError(error.message));
  return data as Appointment[];
}

export async function createAppointment(a: AppointmentInput): Promise<void> {
  const { error } = await supabase.from("appointments").insert(a);
  if (error) throw new Error(friendlyError(error.message));
}

export async function updateAppointment(
  id: string,
  patch: Partial<AppointmentInput>,
): Promise<void> {
  const { error } = await supabase.from("appointments").update(patch).eq("id", id);
  if (error) throw new Error(friendlyError(error.message));
}

export async function deleteAppointment(id: string): Promise<void> {
  const { error } = await supabase.from("appointments").delete().eq("id", id);
  if (error) throw new Error(friendlyError(error.message));
}

/**
 * Décale plusieurs rendez-vous d'un même nombre de minutes.
 * L'ordre des mises à jour évite les chevauchements temporaires :
 * vers le bas on commence par le dernier, vers le haut par le premier.
 */
export async function shiftMany(
  items: Appointment[],
  deltaMin: number,
): Promise<void> {
  const ordered = [...items].sort((a, b) =>
    deltaMin > 0 ? b.start_min - a.start_min : a.start_min - b.start_min,
  );
  for (const it of ordered) {
    await updateAppointment(it.id, { start_min: it.start_min + deltaMin });
  }
}

export async function listAbsences(date: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("day_absences")
    .select("stylist")
    .eq("date", date);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: { stylist: string }) => r.stylist);
}

export async function setAbsent(
  date: string,
  stylist: string,
  absent: boolean,
): Promise<void> {
  if (absent) {
    const { error } = await supabase
      .from("day_absences")
      .upsert({ date, stylist });
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("day_absences")
      .delete()
      .eq("date", date)
      .eq("stylist", stylist);
    if (error) throw new Error(error.message);
  }
}
