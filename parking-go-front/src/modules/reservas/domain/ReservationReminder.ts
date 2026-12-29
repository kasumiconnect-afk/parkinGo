import type { BoletaReserva } from "../../driver/domain/DriverBooking";
export type ReminderThreshold = 30 | 10;
export interface ReminderScope {
  role: "driver" | "operator";
  userId: string;
  parkingId?: string;
}
export interface ReservationReminder {
  identity: string;
  key: string;
  reservationId: string;
  detailId: string;
  code: string;
  spaceCode: string;
  plate: string | null;
  end: string;
  expiresAt: number;
  threshold: ReminderThreshold;
  minutesRemaining: number;
}
export interface ReminderReceipts {
  claim(userId: string, reminder: ReservationReminder, now: number): boolean;
}
export interface ReminderNotifier {
  notify(scopeId: string, reminders: readonly ReservationReminder[]): void;
  synchronize(scopeId: string, activeKeys: ReadonlySet<string>): void;
  clear(scopeId: string): void;
}
export function reservationReminders(
  rows: readonly BoletaReserva[],
  now: number,
  scope: ReminderScope,
): ReservationReminder[] {
  if (
    !scope.userId ||
    !Number.isFinite(now) ||
    (scope.role === "operator" && !scope.parkingId)
  )
    return [];
  const found = new Map<string, ReservationReminder>();
  for (const row of rows) {
    if (row.estado !== "EN_CURSO") continue;
    if (
      scope.role === "driver"
        ? row.clienteId !== scope.userId
        : row.estacionamientoId !== scope.parkingId
    )
      continue;
    for (const detail of row.detalles) {
      if (detail.estado === "CANCELADO") continue;
      const movements = detail.movimientos ?? [];
      if (
        !movements.some(
          (m) =>
            m.tipoMovimiento === "ENTRADA" &&
            Number.isFinite(Date.parse(m.fechaHora)) &&
            Date.parse(m.fechaHora) <= now,
        ) ||
        movements.some((m) => m.tipoMovimiento === "SALIDA")
      )
        continue;
      const end = Date.parse(detail.finReserva),
        remaining = end - now;
      if (!Number.isFinite(end) || remaining <= 0 || remaining > 30 * 60000)
        continue;
      const threshold: ReminderThreshold = remaining <= 10 * 60000 ? 10 : 30;
      const detailId = detail.id ?? detail.espacioId;
      const identity = JSON.stringify([
        row.id,
        detailId,
        new Date(end).toISOString(),
      ]);
      const key = JSON.stringify([identity, threshold]);
      found.set(key, {
        identity,
        key,
        reservationId: row.id,
        detailId,
        code: row.codigoReserva,
        spaceCode: detail.codigoEspacio,
        plate: detail.vehiculoPlaca ?? null,
        end: new Date(end).toISOString(),
        expiresAt: end,
        threshold,
        minutesRemaining: Math.max(1, Math.ceil(remaining / 60000)),
      });
    }
  }
  return [...found.values()].sort(
    (a, b) => a.expiresAt - b.expiresAt || a.key.localeCompare(b.key),
  );
}
export function reminderMessage(reminder: ReservationReminder): string {
  return `${reminder.code} · Plaza ${reminder.spaceCode}${reminder.plate ? " · " + reminder.plate : ""}: ${reminder.minutesRemaining === 1 ? "queda 1 minuto" : "quedan " + reminder.minutesRemaining + " minutos"} para finalizar.`;
}
