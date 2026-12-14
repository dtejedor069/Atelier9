import { useMemo, useRef, useState } from "react";
import { SLOT_MINUTES, minToHHMM } from "../config";
import type { Appointment } from "../api";
import { endMin, formatDuration } from "../schedule";
import Avatar from "./Avatar";

const SLOT_H = 30; // hauteur d'un créneau de 15 min (px)

// 16 teintes bien séparées (on saute de 7 en 7 pour que deux clientes voisines soient très différentes)
const HUES = Array.from({ length: 16 }, (_, i) => ((i * 7) % 16) * 22.5 + 8);

function clientKey(a: Appointment): string {
  return `${a.first_name} ${a.last_name}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function hashKey(k: string): number {
  let h = 0;
  for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
  return h;
}

/** Une couleur par cliente (même nom + prénom = même couleur), distincte des autres clientes du jour. */
function buildColors(list: Appointment[]): Map<string, number> {
  const keys = [...new Set(list.map(clientKey))].sort();
  const used = new Set<number>();
  const out = new Map<string, number>();
  for (const k of keys) {
    let i = hashKey(k) % HUES.length;
    for (let tries = 0; tries < HUES.length && used.has(i); tries++) i = (i + 1) % HUES.length;
    used.add(i);
    out.set(k, HUES[i]);
  }
  return out;
}

interface Props {
  dayStart: number;
  dayEnd: number;
  stylists: string[];
  appointments: Appointment[];
  onCreate: (stylist: string, startMin: number) => void;
  onOpen: (a: Appointment) => void;
  onNudge: (a: Appointment, delta: number) => void;
  onMove: (a: Appointment, stylist: string, startMin: number) => void;
  onResize: (a: Appointment, slots: number) => void;
  photos: Record<string, string>;
  onPhoto: (stylist: string, file: File) => void;
  onRemovePhoto: (stylist: string) => void;
}

export default function Agenda({
  dayStart,
  dayEnd,
  stylists,
  appointments,
  onCreate,
  onOpen,
  onNudge,
  onMove,
  onResize,
  photos,
  onPhoto,
  onRemovePhoto,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoFor, setPhotoFor] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [hover, setHover] = useState<{ stylist: string; min: number } | null>(null);
  // Agrandissement en cours : rendez-vous + nombre de créneaux affiché en direct
  const [resizing, setResizing] = useState<{ id: string; slots: number } | null>(null);
  const resizeStart = useRef<{ y: number; slots: number } | null>(null);

  const colors = useMemo(() => buildColors(appointments), [appointments]);

  const slotStarts: number[] = [];
  for (let m = dayStart; m < dayEnd; m += SLOT_MINUTES) slotStarts.push(m);
  const dragged = appointments.find((a) => a.id === dragId) ?? null;

  function startResize(e: React.PointerEvent, a: Appointment) {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    resizeStart.current = { y: e.clientY, slots: a.slots };
    setResizing({ id: a.id, slots: a.slots });
  }

  function moveResize(e: React.PointerEvent, a: Appointment) {
    if (!resizeStart.current) return;
    const delta = Math.round((e.clientY - resizeStart.current.y) / SLOT_H);
    const maxSlots = Math.floor((dayEnd - a.start_min) / SLOT_MINUTES);
    const next = Math.max(1, Math.min(maxSlots, resizeStart.current.slots + delta));
    setResizing({ id: a.id, slots: next });
  }

  function endResize(a: Appointment) {
    const r = resizing;
    resizeStart.current = null;
    setResizing(null);
    if (r && r.slots !== a.slots) onResize(a, r.slots);
  }

  return (
    <div className="agenda-scroll">
      <div
        className="agenda"
        style={{ gridTemplateColumns: `56px repeat(${stylists.length}, minmax(150px, 1fr))` }}
      >
        <div className="head corner" />
        {stylists.map((s) => (
          <div key={s} className="head">
            <button
              className="avatar-btn"
              title={photos[s] ? `Changer la photo de ${s}` : `Ajouter la photo de ${s}`}
              onClick={() => {
                setPhotoFor(s);
                fileRef.current?.click();
              }}
            >
              <Avatar name={s} url={photos[s]} />
            </button>
            <span>{s}</span>
            {photos[s] && (
              <button
                className="avatar-remove"
                title="Retirer la photo"
                onClick={() => {
                  if (window.confirm(`Retirer la photo de ${s} ?`)) onRemovePhoto(s);
                }}
              >
                ×
              </button>
            )}
          </div>
        ))}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && photoFor) onPhoto(photoFor, f);
            e.target.value = "";
          }}
        />

        {/* colonne des heures */}
        <div className="times" style={{ height: slotStarts.length * SLOT_H }}>
          {slotStarts.map((m, i) => (
            <div
              key={m}
              className={`time ${m % 60 === 0 ? "hour" : ""} ${i % 2 ? "alt" : ""}`}
              style={{ height: SLOT_H }}
            >
              {m % 30 === 0 ? minToHHMM(m) : ""}
            </div>
          ))}
        </div>

        {stylists.map((s) => (
          <div
            key={s}
            className="col"
            style={{ height: slotStarts.length * SLOT_H }}
            onDragOver={(e) => e.preventDefault()}
          >
            {slotStarts.map((m, i) => {
              const isHover = dragged && hover && hover.stylist === s && hover.min === m;
              return (
                <div
                  key={m}
                  className={`cell ${m % 60 === 0 ? "hour" : ""} ${i % 2 ? "alt" : ""} ${isHover ? "drop" : ""}`}
                  style={{ height: SLOT_H }}
                  title={`${s} – ${minToHHMM(m)}`}
                  onClick={() => onCreate(s, m)}
                  onDragEnter={() => setHover({ stylist: s, min: m })}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragged) onMove(dragged, s, m);
                    setDragId(null);
                    setHover(null);
                  }}
                />
              );
            })}

            {appointments
              .filter((a) => a.stylist === s)
              .map((a) => {
                const slots = resizing?.id === a.id ? resizing.slots : a.slots;
                const top = ((a.start_min - dayStart) / SLOT_MINUTES) * SLOT_H;
                const isResizing = resizing?.id === a.id;
                const hue = colors.get(clientKey(a)) ?? 20;
                return (
                  <div
                    key={a.id}
                    className={`appt ${dragId === a.id ? "dragging" : ""} ${isResizing ? "resizing" : ""}`}
                    style={
                      {
                        top,
                        height: slots * SLOT_H - 2,
                        "--bg": `hsl(${hue} 70% 88%)`,
                        "--bd": `hsl(${hue} 55% 45%)`,
                      } as React.CSSProperties
                    }
                    title={`${a.first_name} ${a.last_name}\n${minToHHMM(a.start_min)}–${minToHHMM(
                      endMin({ start_min: a.start_min, slots }),
                    )} (${formatDuration(slots)})${a.service ? `\n${a.service}` : ""}\n${a.phone}`}
                    draggable={!resizing}
                    onDragStart={() => setDragId(a.id)}
                    onDragEnd={() => {
                      setDragId(null);
                      setHover(null);
                    }}
                    onClick={() => onOpen(a)}
                  >
                    <div className="appt-main">
                      <strong>
                        {a.first_name} {a.last_name}
                      </strong>
                      {a.service && <span className="appt-service">{a.service}</span>}
                      {slots >= 2 && (
                        <span className="appt-time">
                          {minToHHMM(a.start_min)} – {minToHHMM(endMin({ start_min: a.start_min, slots }))}
                        </span>
                      )}
                    </div>
                    <div className="nudge" onClick={(e) => e.stopPropagation()}>
                      <button title="Avancer de 15 min" onClick={() => onNudge(a, -SLOT_MINUTES)}>
                        ▲
                      </button>
                      <button title="Reculer de 15 min" onClick={() => onNudge(a, SLOT_MINUTES)}>
                        ▼
                      </button>
                    </div>
                    <div
                      className="resize-handle"
                      title="Tirer vers le bas ou le haut pour changer la durée"
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => startResize(e, a)}
                      onPointerMove={(e) => moveResize(e, a)}
                      onPointerUp={() => endResize(a)}
                      onPointerCancel={() => {
                        resizeStart.current = null;
                        setResizing(null);
                      }}
                    />
                    {isResizing && <div className="resize-badge">{formatDuration(slots)}</div>}
                  </div>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}
