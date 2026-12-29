import type { BoletaReserva } from "../../driver/domain/DriverBooking";
import type { ReservationFilters } from "./ReservationFilters";
import { operationalMoney, operationalReport } from "./OperationalReport";
export interface ExportDocument {
  title: string;
  filename: string;
  metadata: string[];
  headers: string[];
  rows: string[][];
  notes: string[];
}
const note = "Documento de control interno. No es una factura fiscal.";
function date(value: string): string {
  const time = Date.parse(value);
  return Number.isFinite(time)
    ? new Date(time).toLocaleString("es-BO", {
        timeZone: "America/La_Paz",
        hour12: false,
      })
    : "No disponible";
}
function metadata(rows: readonly BoletaReserva[], now: number): string[] {
  return [
    `Generado: ${date(new Date(now).toISOString())} · Bolivia (UTC−4)`,
    `Parqueo: ${[...new Set(rows.map((row) => row.estacionamientoNombre))].join(" / ") || "Sin reservas en la consulta"}`,
  ];
}
export function reservationsDocument(
  rows: readonly BoletaReserva[],
  filters: ReservationFilters,
  total: number,
  now = Date.now(),
): ExportDocument {
  return {
    title: "ParkinGo · Reservas filtradas",
    filename: "parkingo-reservas-filtradas",
    metadata: [
      ...metadata(rows, now),
      `Alcance: ${rows.length} de ${total} reservas consultadas`,
      `Búsqueda: ${filters.search.trim() || "Sin texto"}`,
      `Uso desde: ${filters.from || "Sin límite"} · hasta: ${filters.to || "Sin límite"}`,
      `Modalidad: ${filters.modality === "ALL" ? "Todas" : filters.modality} · Estado: ${filters.status === "ALL" ? "Todos" : filters.status}`,
      `Método: ${filters.paymentMethod === "ALL" ? "Todos" : filters.paymentMethod} · Estado de pago: ${filters.paymentState === "ALL" ? "Todos" : filters.paymentState}`,
    ],
    headers: [
      "Código",
      "Conductor",
      "Modalidad",
      "Estado",
      "Plazas y placas",
      "Inicio por plaza (Bolivia)",
      "Fin por plaza (Bolivia)",
      "Importe de reserva (Bs.)",
      "Pagos registrados",
    ],
    rows: rows.map((row) => [
      row.codigoReserva,
      row.clienteNombre,
      row.modalidad,
      row.estado,
      row.detalles
        .map((d) => `${d.codigoEspacio}: ${d.vehiculoPlaca ?? "Sin placa"}`)
        .join("\n"),
      row.detalles
        .map((d) => `${d.codigoEspacio}: ${date(d.inicioReserva)}`)
        .join("\n"),
      row.detalles
        .map((d) => `${d.codigoEspacio}: ${date(d.finReserva)}`)
        .join("\n"),
      Number.isFinite(row.total) ? row.total.toFixed(2) : "No disponible",
      row.pagos
        ? row.pagos
            .map(
              (p) =>
                `${p.metodoPago} · ${p.estado} · ${Number.isFinite(p.monto) ? p.monto.toFixed(2) : "No disponible"} Bs.`,
            )
            .join("\n") || "Sin registros"
        : "No disponible",
    ]),
    notes: [
      note,
      "Una fila por reserva, con todas sus plazas. El importe de reserva no equivale a un pago completado.",
      "Fechas de uso en Bolivia. Los filtros se aplican a reservas completas. No se incluyen tokens de acceso ni correos.",
    ],
  };
}
export function operationsDocument(
  rows: readonly BoletaReserva[],
  now = Date.now(),
): ExportDocument {
  const r = operationalReport(rows, now);
  return {
    title: "ParkinGo · Reporte operativo",
    filename: "parkingo-reporte-operativo",
    metadata: [
      ...metadata(rows, now),
      `Alcance: todas las ${rows.length} reservas consultadas; no aplica filtros de la lista.`,
    ],
    headers: ["Indicador", "Valor"],
    rows: [
      ["Total cobrado completado", operationalMoney(r.totalRecaudado)],
      ["Efectivo completado", operationalMoney(r.cash)],
      ["QR confirmado manualmente", operationalMoney(r.qr)],
      ["Otros métodos completados", operationalMoney(r.other)],
      [
        "Saldo pendiente de reservas activas",
        operationalMoney(r.totalPorCobrar),
      ],
      [
        "Reservas con saldo pendiente",
        r.pendientesCount === null
          ? "No disponible"
          : String(r.pendientesCount),
      ],
      ["Pagos reembolsados registrados", operationalMoney(r.refunds)],
      ["Plazas confirmadas", String(r.confirmadasCount)],
      ["Entradas registradas", String(r.entries)],
      ["Salidas registradas", String(r.exits)],
      ["Vehículos dentro", String(r.inside)],
      ["Reservas con datos de pago incompletos", String(r.missing)],
    ],
    notes: [
      note,
      "Resumen acumulado del estado actual. No es un cierre histórico de caja ni conciliación bancaria.",
      "Los reembolsados se presentan separados; no se restan otra vez de los completados. El QR requiere confirmación manual.",
    ],
  };
}
function cell(value: string): string {
  let start = 0;
  while (
    start < value.length &&
    (value.charCodeAt(start) <= 32 || value[start].trim() === "")
  )
    start++;
  const safe = /^[=+@-]/.test(value.slice(start)) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}
export function documentCsv(doc: ExportDocument): string {
  return (
    "\uFEFF" +
    [
      [doc.title],
      ...doc.metadata.map((v) => [v]),
      doc.headers,
      ...doc.rows,
      ...doc.notes.map((v) => [v]),
    ]
      .map((row) => row.map(cell).join(";"))
      .join("\r\n")
  );
}
