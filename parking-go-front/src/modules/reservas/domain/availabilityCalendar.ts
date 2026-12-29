import type { AvailabilityCalendar, CalendarInterval } from "./Disponibilidad";
export type CalendarKind =
  | "pending"
  | "confirmed"
  | "occupied"
  | "contracted"
  | "overstay"
  | "release"
  | "cancelled"
  | "completed";
export interface CalendarSegment {
  kind: CalendarKind;
  label: string;
  start: string;
  end: string;
  left: number;
  width: number;
}
export interface CalendarEntry {
  interval: CalendarInterval;
  segments: CalendarSegment[];
}
const dayMs = 86400000;
export function boliviaDate(now: Date = new Date()): string {
  return new Date(now.getTime() - 4 * 3600000).toISOString().slice(0, 10);
}
export function validCalendarDate(value: string): boolean {
  const time = Date.parse(value + "T00:00:00-04:00");
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(time) &&
    boliviaDate(new Date(time)) === value
  );
}
export function moveCalendarDate(value: string, delta: number): string {
  return boliviaDate(
    new Date(Date.parse(value + "T00:00:00-04:00") + delta * dayMs),
  );
}
export function calendarTime(value: string): string {
  return new Intl.DateTimeFormat("es-BO", {
    timeZone: "America/La_Paz",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
}
export function calendarDateTime(value: string): string {
  return new Intl.DateTimeFormat("es-BO", {
    timeZone: "America/La_Paz",
    dateStyle: "short",
    timeStyle: "short",
    hourCycle: "h23",
  }).format(new Date(value));
}
export function calendarEntry(
  interval: CalendarInterval,
  calendar: Pick<AvailabilityCalendar, "inicio" | "fin" | "consultadoEn">,
): CalendarEntry {
  const start = Date.parse(calendar.inicio),
    end = Date.parse(calendar.fin),
    now = Date.parse(calendar.consultadoEn);
  const plannedStart = Date.parse(interval.inicioReserva),
    plannedEnd = Date.parse(interval.finReserva);
  const entry = interval.entradaReal ? Date.parse(interval.entradaReal) : null;
  const exit = interval.salidaReal ? Date.parse(interval.salidaReal) : null;
  const segments: CalendarSegment[] = [];
  const add = (
    kind: CalendarKind,
    label: string,
    from: number,
    until: number,
  ): void => {
    const a = Math.max(start, from),
      b = Math.min(end, until);
    if (![a, b, start, end].every(Number.isFinite) || b <= a || end <= start)
      return;
    segments.push({
      kind,
      label,
      start: new Date(a).toISOString(),
      end: new Date(b).toISOString(),
      left: ((a - start) / (end - start)) * 100,
      width: ((b - a) / (end - start)) * 100,
    });
  };
  const cancelled =
    interval.estadoReserva === "CANCELADA" ||
    interval.estadoDetalle === "CANCELADO";
  if (entry !== null && Number.isFinite(entry)) {
    const observedEnd = exit ?? now;
    add(
      "occupied",
      "Ocupación registrada",
      entry,
      Math.min(observedEnd, plannedEnd),
    );
    add(
      "overstay",
      "Exceso de estadía registrado",
      Math.max(entry, plannedEnd),
      observedEnd,
    );
    if (exit === null) {
      if (!cancelled)
        add(
          "contracted",
          "Estadía en curso · tiempo contratado",
          Math.max(now, entry),
          plannedEnd,
        );
      add(
        "release",
        "Salida pendiente · sin hora de liberación",
        Math.max(now, entry, cancelled ? entry : plannedEnd),
        end,
      );
    }
  } else if (cancelled)
    add("cancelled", "Cancelada · no bloquea", plannedStart, plannedEnd);
  else if (interval.estadoReserva === "COMPLETADA")
    add(
      "completed",
      "Finalizada · horario reservado",
      plannedStart,
      plannedEnd,
    );
  else if (interval.estadoReserva === "EN_CURSO")
    add(
      "release",
      "Estadía en curso · verificar movimientos",
      plannedStart,
      end,
    );
  else
    add(
      interval.estadoReserva === "PENDIENTE_PAGO" ? "pending" : "confirmed",
      interval.estadoReserva === "PENDIENTE_PAGO"
        ? "Pago pendiente"
        : "Reserva confirmada",
      plannedStart,
      plannedEnd,
    );
  return { interval, segments };
}
