import { useEffect, useState } from "react";
import {
  STYLISTS,
  SERVICE_SUGGESTIONS,
  SLOT_MINUTES,
  hoursFor,
  isOpenDay,
  minToHHMM,
} from "../config";
import { fromISO } from "../dates";
import { deleteClient, searchClients, type Appointment, type AppointmentInput, type Client } from "../api";
import { endMin, formatDuration } from "../schedule";

interface Props {
  /** Rendez-vous existant (modification) ou valeurs initiales (création). */
  initial: Partial<Appointment> & { date: string; start_min: number; stylist: string };
  isEdit: boolean;
  onSave: (values: AppointmentInput) => Promise<void>;
  onDelete?: () => Promise<void>;
  onShift?: (delta: number, cascade: boolean) => Promise<void>;
  onDuplicate?: () => void;
  onClose: () => void;
}

export default function AppointmentModal({
  initial,
  isEdit,
  onSave,
  onDelete,
  onShift,
  onDuplicate,
  onClose,
}: Props) {
  const [lastName, setLastName] = useState(initial.last_name ?? "");
  const [firstName, setFirstName] = useState(initial.first_name ?? "");
  const [phone, setPhone] = useState(initial.phone ?? "");
  const [email, setEmail] = useState(initial.email ?? "");
  const [service, setService] = useState(initial.service ?? "");
  const [stylist, setStylist] = useState(initial.stylist);
  const [date, setDate] = useState(initial.date);
  const [start, setStart] = useState(initial.start_min);
  const [slots, setSlots] = useState(initial.slots ?? 1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<Client[]>([]);
  const [typed, setTyped] = useState(false); // les suggestions ne s'ouvrent que quand on tape
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!typed) return;
    const t = window.setTimeout(async () => setSuggestions(await searchClients(lastName)), 150);
    return () => window.clearTimeout(t);
  }, [lastName, typed]);

  async function removeClient(c: Client) {
    const ok = window.confirm(
      `Êtes-vous vraiment sûr de vouloir supprimer ${c.first_name} ${c.last_name} (${c.phone}) du fichier clients ?\n\nSes rendez-vous existants ne sont pas supprimés.`,
    );
    if (!ok) return;
    try {
      await deleteClient(c.id);
      setSuggestions(await searchClients(lastName));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function pick(c: Client) {
    setLastName(c.last_name);
    setFirstName(c.first_name);
    setPhone(c.phone);
    setEmail(c.email ?? "");
    setTyped(false);
    setSuggestions([]);
  }

  const hours = hoursFor(fromISO(date)) ?? hoursFor(fromISO(initial.date))!;
  const startOptions: number[] = [];
  for (let m = hours.start; m < hours.end; m += SLOT_MINUTES) startOptions.push(m);
  const maxSlots = Math.max(1, Math.floor((hours.end - start) / SLOT_MINUTES));
  const slotOptions = Array.from({ length: Math.min(maxSlots, 24) }, (_, i) => i + 1);

  function validate(): string | null {
    if (!lastName.trim()) return "Le nom est obligatoire.";
    if (!firstName.trim()) return "Le prénom est obligatoire.";
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) return "Numéro de téléphone invalide (10 chiffres minimum).";
    if (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))
      return "Adresse e-mail invalide.";
    if (!isOpenDay(fromISO(date))) return "Le salon est fermé ce jour-là.";
    if (endMin({ start_min: start, slots }) > hours.end)
      return "Le rendez-vous dépasse l'heure de fermeture.";
    return null;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = validate();
    if (v) return setError(v);
    setBusy(true);
    setError(null);
    try {
      await onSave({
        date,
        start_min: start,
        slots,
        stylist,
        last_name: lastName.trim(),
        first_name: firstName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        service: service.trim() || null,
      });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function shift(delta: number, cascade: boolean) {
    if (!onShift) return;
    setBusy(true);
    setError(null);
    try {
      await onShift(delta, cascade);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!onDelete) return;
    setBusy(true);
    try {
      await onDelete();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <h2>{isEdit ? "Modifier le rendez-vous" : "Nouveau rendez-vous"}</h2>
        <form onSubmit={submit}>
          <div className="row">
            <label className="suggest-wrap">
              Nom *
              <input
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value);
                  setTyped(true);
                }}
                onBlur={() => setSuggestions([])}
                autoComplete="off"
                autoFocus
              />
              {typed && suggestions.length > 0 && (
                <ul className="suggest">
                  {suggestions.map((c) => (
                    <li
                      key={c.id}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        pick(c);
                      }}
                    >
                      <div className="suggest-text">
                        <strong>
                          {c.last_name} {c.first_name}
                        </strong>
                        <span className="muted">{c.phone}</span>
                      </div>
                      <button
                        type="button"
                        className="suggest-del"
                        title="Supprimer cette cliente du fichier"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          removeClient(c);
                        }}
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </label>
            <label>
              Prénom *
              <input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </label>
          </div>
          <div className="row">
            <label>
              Téléphone *
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="06 12 34 56 78"
              />
            </label>
            <label>
              E-mail (optionnel)
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          </div>
          <label>
            Prestation (optionnel)
            <input
              list="service-list"
              value={service}
              onChange={(e) => setService(e.target.value)}
              placeholder="Couleur, mèches, coupe…"
            />
            <datalist id="service-list">
              {SERVICE_SUGGESTIONS.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </label>
          <div className="row">
            <label>
              Coiffeuse
              <select value={stylist} onChange={(e) => setStylist(e.target.value)}>
                {STYLISTS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          <div className="row">
            <label>
              Heure
              <select value={start} onChange={(e) => setStart(Number(e.target.value))}>
                {startOptions.map((m) => (
                  <option key={m} value={m}>
                    {minToHHMM(m)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Durée
              <select value={slots} onChange={(e) => setSlots(Number(e.target.value))}>
                {slotOptions.map((n) => (
                  <option key={n} value={n}>
                    {formatDuration(n)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {isEdit && onShift && (
            <div className="shift-box">
              <strong>Décaler (retard, imprévu…)</strong>
              <div className="shift-line">
                <span>Ce rendez-vous</span>
                <button type="button" className="btn small" disabled={busy} onClick={() => shift(-30, false)}>−30 min</button>
                <button type="button" className="btn small" disabled={busy} onClick={() => shift(-15, false)}>−15</button>
                <button type="button" className="btn small" disabled={busy} onClick={() => shift(15, false)}>+15</button>
                <button type="button" className="btn small" disabled={busy} onClick={() => shift(30, false)}>+30 min</button>
              </div>
              <div className="shift-line">
                <span>Lui + les suivants</span>
                <button type="button" className="btn small" disabled={busy} onClick={() => shift(-15, true)}>−15</button>
                <button type="button" className="btn small" disabled={busy} onClick={() => shift(15, true)}>+15</button>
                <button type="button" className="btn small" disabled={busy} onClick={() => shift(30, true)}>+30 min</button>
              </div>
              <small className="muted">« Les suivants » = les autres rendez-vous de la même coiffeuse ce jour-là.</small>
            </div>
          )}

          {error && <div className="error">{error}</div>}

          <div className="actions">
            {isEdit && onDelete && !confirmDelete && (
              <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                Supprimer
              </button>
            )}
            {isEdit && confirmDelete && (
              <button type="button" className="btn danger solid" onClick={remove} disabled={busy}>
                Confirmer la suppression
              </button>
            )}
            {isEdit && onDuplicate && (
              <button type="button" className="btn" onClick={onDuplicate} disabled={busy}>
                Dupliquer
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn" onClick={onClose} disabled={busy}>
              Annuler
            </button>
            <button className="btn primary" disabled={busy}>
              {isEdit ? "Enregistrer" : "Créer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
