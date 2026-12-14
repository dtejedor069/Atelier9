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

// ---------- Fichier clients ----------

export interface Client {
  id: string;
  last_name: string;
  first_name: string;
  phone: string;
  email: string | null;
}

const norm = (v: string) => v.trim().replace(/\s+/g, " ").toLowerCase();

/** Cherche les clientes dont le nom commence par `q`. */
export async function searchClients(q: string): Promise<Client[]> {
  const key = norm(q).replace(/[%_]/g, "");
  if (key.length < 2) return [];
  const { data, error } = await supabase
    .from("clients")
    .select("id,last_name,first_name,phone,email")
    .like("key_last", `${key}%`)
    .order("last_name")
    .order("first_name")
    .limit(8);
  if (error) return [];
  return data as Client[];
}

/** Enregistre (ou met à jour) la cliente. Ne bloque jamais l'enregistrement du rendez-vous. */
export async function saveClient(c: {
  last_name: string;
  first_name: string;
  phone: string;
  email: string | null;
}): Promise<void> {
  const phone_digits = c.phone.replace(/\D/g, "");
  if (!phone_digits) return;
  await supabase.from("clients").upsert(
    {
      last_name: c.last_name.trim(),
      first_name: c.first_name.trim(),
      phone: c.phone.trim(),
      email: c.email,
      key_last: norm(c.last_name),
      key_first: norm(c.first_name),
      phone_digits,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key_last,key_first,phone_digits" },
  );
}

/** Retire une cliente du fichier clients (ses rendez-vous restent inchangés). */
export async function deleteClient(id: string): Promise<void> {
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
