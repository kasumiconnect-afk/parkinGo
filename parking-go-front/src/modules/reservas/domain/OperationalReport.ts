import type { BoletaReserva } from "../../driver/domain/DriverBooking";
/** Snapshot of current records, not a historical cash ledger. Amounts accumulate in cents. */
export function operationalReport(
  rows: readonly BoletaReserva[],
  now = Date.now(),
) {
  let cash = 0,
    qr = 0,
    other = 0,
    refunds = 0,
    pending = 0,
    pendingCount = 0,
    missing = 0,
    entries = 0,
    exits = 0,
    inside = 0,
    spaces = 0;
  const seen = new Set<string>();
  for (const row of rows) {
    let paid = 0,
      known = Array.isArray(row.pagos);
    for (const payment of row.pagos ?? []) {
      if (seen.has(payment.id)) {
        known = false;
        continue;
      }
      seen.add(payment.id);
      if (!Number.isFinite(payment.monto) || payment.monto < 0) {
        known = false;
        continue;
      }
      const cents = Math.round(payment.monto * 100);
      if (payment.estado === "COMPLETADO") {
        paid += cents;
        if (payment.metodoPago === "EFECTIVO") cash += cents;
        else if (payment.metodoPago === "QR") qr += cents;
        else other += cents;
      }
      if (payment.estado === "REEMBOLSADO") refunds += cents;
    }
    const active = row.estado !== "CANCELADA" && row.estado !== "COMPLETADA";
    if (!Number.isFinite(row.total) || row.total < 0) known = false;
    if (!known) missing++;
    else if (active) {
      const balance = Math.max(0, Math.round(row.total * 100) - paid);
      pending += balance;
      if (balance > 0) pendingCount++;
    }
    for (const detail of row.detalles) {
      const movements = (detail.movimientos ?? []).filter(
        (m) =>
          Number.isFinite(Date.parse(m.fechaHora)) &&
          Date.parse(m.fechaHora) <= now,
      );
      const entered = movements.some((m) => m.tipoMovimiento === "ENTRADA"),
        left = movements.some((m) => m.tipoMovimiento === "SALIDA");
      entries += movements.filter((m) => m.tipoMovimiento === "ENTRADA").length;
      exits += movements.filter((m) => m.tipoMovimiento === "SALIDA").length;
      if (entered && !left) inside++;
      if (
        (row.estado === "CONFIRMADA" || row.estado === "EN_CURSO") &&
        detail.estado !== "CANCELADO" &&
        !left
      )
        spaces++;
    }
  }
  const amount = (cents: number): number | null =>
    missing ? null : cents / 100;
  return {
    totalCount: rows.length,
    totalRecaudado: amount(cash + qr + other),
    cash: amount(cash),
    qr: amount(qr),
    other: amount(other),
    refunds: amount(refunds),
    totalPorCobrar: amount(pending),
    pendientesCount: missing ? null : pendingCount,
    confirmadasCount: spaces,
    missing,
    entries,
    exits,
    inside,
  };
}

export function operationalMoney(value: number | null): string {
  return value === null ? "No disponible" : `Bs. ${value.toFixed(2)}`;
}
