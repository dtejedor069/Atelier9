import { useState } from "react";
import { SLOT_MINUTES, minToHHMM } from "../config";
import type { Appointment } from "../api";
import { endMin } from "../schedule";

const SLOT_H = 30; // hauteur d'un créneau de 15 min (px)

interface Props {
  dayStart: number;
  dayEnd: number;
  stylists: string[];
  appointments: Appointment[];
  onCreate: (stylist: string, startMin: number) => void;
  onOpen: (a: Appointment) => void;
  onNudge: (a: Appointment, delta: number) => void;
  onMove: (a: Appointment, stylist: string, startMin: number) => void;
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
}: Props) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [hover, setHover] = useState<{ stylist: string; min: number } | null>(null);

  const slotStarts: number[] = [];
  for (let m = dayStart; m < dayEnd; m += SLOT_MINUTES) slotStarts.push(m);
  const dragged = appointments.find((a) => a.id === dragId) ?? null;

  return (
    <div className="agenda-scroll">
      <div
        className="agenda"
        style={{ gridTemplateColumns: `56px repeat(${stylists.length}, minmax(150px, 1fr))` }}
      >
        <div className="head corner" />
        {stylists.map((s) => (
          <div key={s} className="head">
            {s}
          </div>
        ))}

        {/* colonne des heures */}
        <div className="times" style={{ height: slotStarts.length * SLOT_H }}>
          {slotStarts.map((m) => (
            <div
              key={m}
              className={`time ${m % 60 === 0 ? "hour" : ""}`}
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
            {slotStarts.map((m) => {
              const isHover =
                dragged && hover && hover.stylist === s && hover.min === m;
              return (
                <div
                  key={m}
                  className={`cell ${m % 60 === 0 ? "hour" : ""} ${isHover ? "drop" : ""}`}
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
                const top = ((a.start_min - dayStart) / SLOT_MINUTES) * SLOT_H;
                const height = a.slots * SLOT_H;
                return (
                  <div
                    key={a.id}
                    className={`appt ${dragId === a.id ? "dragging" : ""}`}
                    style={{ top, height: height - 2 }}
                    draggable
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
                      <span className="appt-time">
                        {minToHHMM(a.start_min)}–{minToHHMM(endMin(a))}
                      </span>
                      {a.slots >= 2 && <span className="appt-phone">{a.phone}</span>}
                    </div>
                    <div className="nudge" onClick={(e) => e.stopPropagation()}>
                      <button title="Avancer de 15 min" onClick={() => onNudge(a, -SLOT_MINUTES)}>
                        ▲
                      </button>
                      <button title="Reculer de 15 min" onClick={() => onNudge(a, SLOT_MINUTES)}>
                        ▼
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}
