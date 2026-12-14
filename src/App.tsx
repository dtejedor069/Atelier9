import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { isConfigured, supabase } from "./supabase";
import {
  SALON_NAME,
  STYLISTS,
  SLOT_MINUTES,
  hoursFor,
  isOpenDay,
  minToHHMM,
} from "./config";
import { formatLong, fromISO, nextOpenDay, stepOpenDay, toISO } from "./dates";
import {
  type Appointment,
  type AppointmentInput,
  createAppointment,
  deleteAppointment,
  listAbsences,
  listAppointments,
  saveClient,
  setAbsent,
  shiftMany,
  updateAppointment,
} from "./api";
import { checkShift, hasConflict } from "./schedule";
import { loadPhotoUrls, removePhoto, uploadPhoto } from "./photos";
import Login from "./components/Login";
import Agenda from "./components/Agenda";
import AppointmentModal from "./components/AppointmentModal";

type ModalState =
  | { kind: "create"; stylist: string; start_min: number; prefill?: Appointment }
  | { kind: "edit"; appt: Appointment }
  | null;

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!isConfigured) {
      setReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!isConfigured) {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <h1 className="brand">{SALON_NAME}</h1>
          <div className="error">
            Configuration manquante : définissez <code>VITE_SUPABASE_URL</code> et{" "}
            <code>VITE_SUPABASE_ANON_KEY</code> (voir le README).
          </div>
        </div>
      </div>
    );
  }
  if (!ready) return <div className="login-wrap muted">Chargement…</div>;
  if (!session) return <Login />;
  return <Planner />;
}

function Planner() {
  const [day, setDay] = useState<Date>(() => nextOpenDay(new Date()));
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [absent, setAbsentList] = useState<string[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [drop, setDrop] = useState<{ appt: Appointment; stylist: string; start: number } | null>(null);

  const iso = toISO(day);
  const hours = hoursFor(day)!;
  const visibleStylists = STYLISTS.filter((s) => !absent.includes(s));

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [a, ab] = await Promise.all([listAppointments(iso), listAbsences(iso)]);
      setAppts(a);
      setAbsentList(ab);
    } catch (e) {
      flash((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [iso]);

  useEffect(() => {
    reload();
  }, [reload]);

  const reloadPhotos = useCallback(async () => {
    setPhotos(await loadPhotoUrls(STYLISTS));
  }, []);

  useEffect(() => {
    reloadPhotos();
  }, [reloadPhotos]);

  async function changePhoto(stylist: string, file: File) {
    try {
      await uploadPhoto(stylist, file);
      await reloadPhotos();
      flash(`Photo de ${stylist} enregistrée.`);
    } catch (e) {
      flash(`Photo non enregistrée : ${(e as Error).message}`);
    }
  }

  async function deletePhoto(stylist: string) {
    try {
      await removePhoto(stylist);
      await reloadPhotos();
    } catch (e) {
      flash((e as Error).message);
    }
  }

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  }

  async function save(values: AppointmentInput) {
    if (modal?.kind === "edit") await updateAppointment(modal.appt.id, values);
    else await createAppointment(values);
    saveClient(values).catch(() => {});
    setModal(null);
    // Si on a déplacé le rendez-vous vers un autre jour, on y va.
    if (values.date !== iso && isOpenDay(fromISO(values.date))) setDay(fromISO(values.date));
    else await reload();
  }

  async function remove(a: Appointment) {
    await deleteAppointment(a.id);
    setModal(null);
    await reload();
  }

  /** Décale un rendez-vous (et éventuellement les suivants de la même coiffeuse). */
  async function shift(a: Appointment, delta: number, cascade: boolean) {
    const moved = cascade
      ? appts.filter((o) => o.stylist === a.stylist && o.start_min >= a.start_min)
      : [a];
    const problem = checkShift(appts, moved, delta, hours.start, hours.end);
    if (problem) {
      flash(problem);
      throw new Error(problem);
    }
    await shiftMany(moved, delta);
    setModal(null);
    await reload();
  }

  async function nudge(a: Appointment, delta: number) {
    try {
      await shift(a, delta, false);
    } catch {
      /* message déjà affiché */
    }
  }

  /** Lâcher un rendez-vous sur un créneau : on demande Déplacer ou Dupliquer. */
  function askDrop(a: Appointment, stylist: string, start: number) {
    if (a.stylist === stylist && a.start_min === start) return;
    if (start + a.slots * SLOT_MINUTES > hours.end) return flash("Dépasse l'heure de fermeture.");
    setDrop({ appt: a, stylist, start });
  }

  async function confirmDrop(mode: "move" | "copy") {
    if (!drop) return;
    const { appt, stylist, start } = drop;
    const ignore = mode === "move" ? new Set([appt.id]) : new Set<string>();
    if (hasConflict(appts, stylist, start, appt.slots, ignore)) {
      setDrop(null);
      return flash("Ce créneau est déjà occupé.");
    }
    try {
      if (mode === "move") {
        await updateAppointment(appt.id, { stylist, start_min: start });
      } else {
        const { id: _id, ...rest } = appt;
        await createAppointment({ ...rest, stylist, start_min: start });
      }
      setDrop(null);
      await reload();
    } catch (e) {
      setDrop(null);
      flash((e as Error).message);
    }
  }

  async function resize(a: Appointment, slots: number) {
    if (hasConflict(appts, a.stylist, a.start_min, slots, new Set([a.id])))
      return flash("Impossible : la durée chevaucherait un autre rendez-vous.");
    try {
      await updateAppointment(a.id, { slots });
      await reload();
    } catch (e) {
      flash((e as Error).message);
    }
  }

  async function toggleAbsence(s: string) {
    const isAbsent = absent.includes(s);
    if (!isAbsent && appts.some((a) => a.stylist === s)) {
      return flash(`${s} a déjà des rendez-vous : déplacez-les ou supprimez-les d'abord.`);
    }
    try {
      await setAbsent(iso, s, !isAbsent);
      await reload();
    } catch (e) {
      flash((e as Error).message);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="brand">{SALON_NAME}</h1>
        <div className="datenav">
          <button className="btn" onClick={() => setDay(stepOpenDay(day, -1))}>
            ‹
          </button>
          <div className="date-label">
            <strong>{formatLong(day)}</strong>
            <span className="muted">
              {minToHHMM(hours.start)} – {minToHHMM(hours.end)}
              {loading ? " · …" : ` · ${appts.length} rendez-vous`}
            </span>
          </div>
          <button className="btn" onClick={() => setDay(stepOpenDay(day, 1))}>
            ›
          </button>
          <button className="btn" onClick={() => setDay(nextOpenDay(new Date()))}>
            Prochain jour
          </button>
          <input
            type="date"
            value={iso}
            onChange={(e) => {
              const d = fromISO(e.target.value);
              if (!isNaN(d.getTime())) {
                if (isOpenDay(d)) setDay(d);
                else flash("Le salon est fermé ce jour-là.");
              }
            }}
          />
        </div>
        <button className="btn ghost" onClick={() => supabase.auth.signOut()}>
          Déconnexion
        </button>
      </header>

      <div className="staff-bar">
        <span className="muted">Présentes ce jour :</span>
        {STYLISTS.map((s) => (
          <button
            key={s}
            className={`chip ${absent.includes(s) ? "off" : "on"}`}
            onClick={() => toggleAbsence(s)}
          >
            {s}
          </button>
        ))}
      </div>

      {visibleStylists.length === 0 ? (
        <p className="empty muted">Aucune coiffeuse sélectionnée pour ce jour.</p>
      ) : (
        <Agenda
          dayStart={hours.start}
          dayEnd={hours.end}
          stylists={visibleStylists}
          appointments={appts}
          onCreate={(stylist, start_min) => setModal({ kind: "create", stylist, start_min })}
          onOpen={(appt) => setModal({ kind: "edit", appt })}
          onNudge={nudge}
          onMove={askDrop}
          onResize={resize}
          photos={photos}
          onPhoto={changePhoto}
          onRemovePhoto={deletePhoto}
        />
      )}

      {modal && (
        <AppointmentModal
          key={
            modal.kind === "edit"
              ? modal.appt.id
              : `new-${modal.prefill ? "dup-" : ""}${modal.stylist}-${modal.start_min}`
          }
          isEdit={modal.kind === "edit"}
          initial={
            modal.kind === "edit"
              ? modal.appt
              : modal.prefill
                ? { ...modal.prefill, id: undefined, date: iso, start_min: modal.start_min, stylist: modal.stylist }
                : { date: iso, start_min: modal.start_min, stylist: modal.stylist, slots: 1 }
          }
          onSave={save}
          onDelete={modal.kind === "edit" ? () => remove(modal.appt) : undefined}
          onShift={
            modal.kind === "edit"
              ? (delta, cascade) => shift(modal.appt, delta, cascade)
              : undefined
          }
          onDuplicate={
            modal.kind === "edit"
              ? () => {
                  const a = modal.appt;
                  const after = a.start_min + a.slots * SLOT_MINUTES;
                  setModal({
                    kind: "create",
                    stylist: a.stylist,
                    start_min: after + a.slots * SLOT_MINUTES <= hours.end ? after : a.start_min,
                    prefill: a,
                  });
                }
              : undefined
          }
          onClose={() => setModal(null)}
        />
      )}

      {drop && (
        <div className="overlay" onMouseDown={() => setDrop(null)}>
          <div className="modal small" onMouseDown={(e) => e.stopPropagation()}>
            <h2>
              {drop.appt.first_name} {drop.appt.last_name}
            </h2>
            <p className="muted">
              Vers {drop.stylist} à {minToHHMM(drop.start)}. Que voulez-vous faire ?
            </p>
            <div className="choice">
              <button className="btn primary" onClick={() => confirmDrop("move")}>
                Déplacer
              </button>
              <button className="btn" onClick={() => confirmDrop("copy")}>
                Dupliquer
              </button>
              <button className="btn ghost" onClick={() => setDrop(null)}>
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
