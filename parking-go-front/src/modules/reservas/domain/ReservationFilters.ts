import type {
  BoletaReserva,
  DetalleBoletaEspacio,
  EstadoReserva,
} from "../../driver/domain/DriverBooking";
import { validCalendarDate } from "./availabilityCalendar";
export type PaymentFilter =
  | "ALL"
  | "PENDIENTE"
  | "COMPLETADO"
  | "FALLIDO"
  | "REEMBOLSADO"
  | "SIN_REGISTRO"
  | "NO_DISPONIBLE";
export interface ReservationFilters {
  search: string;
  from: string;
  to: string;
  modality: "ALL" | "HORA" | "DIA" | "MES";
  status: "ALL" | EstadoReserva;
  paymentMethod: "ALL" | "EFECTIVO" | "QR";
  paymentState: PaymentFilter;
}
export type ReservationFilterChange = <K extends keyof ReservationFilters>(
  key: K,
  value: ReservationFilters[K],
) => void;
export function initialReservationFilters(): ReservationFilters {
  return {
    search: "",
    from: "",
    to: "",
    modality: "ALL",
    status: "ALL",
    paymentMethod: "ALL",
    paymentState: "ALL",
  };
}
export function normalizeReservationSearch(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}
function compact(value: string): string {
  return normalizeReservationSearch(value).replace(/[\s-]+/g, "");
}
export function reservationFiltersError(
  filters: ReservationFilters,
): string | null {
  if (
    (filters.from && !validCalendarDate(filters.from)) ||
    (filters.to && !validCalendarDate(filters.to))
  )
    return "Selecciona fechas válidas.";
  if (filters.from && filters.to && filters.from > filters.to)
    return "La fecha de uso desde no puede ser posterior a la fecha hasta.";
  return null;
}
export function hasReservationFilters(filters: ReservationFilters): boolean {
  return Boolean(
    filters.search.trim() ||
    filters.from ||
    filters.to ||
    filters.modality !== "ALL" ||
    filters.status !== "ALL" ||
    filters.paymentMethod !== "ALL" ||
    filters.paymentState !== "ALL",
  );
}
function matchesUsage(
  detail: DetalleBoletaEspacio,
  lower: number,
  upper: number,
  now: number,
): boolean {
  const start = Date.parse(detail.inicioReserva),
    end = Date.parse(detail.finReserva);
  if (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start < end &&
    start < upper &&
    end > lower
  )
    return true;
  const entry = detail.movimientos?.find((m) => m.tipoMovimiento === "ENTRADA");
  if (!entry) return false;
  const entered = Date.parse(entry.fechaHora),
    exit = detail.movimientos?.find((m) => m.tipoMovimiento === "SALIDA");
  if (!Number.isFinite(entered) || entered > now) return false;
  if (!exit) return entered < upper && now >= lower;
  const left = Date.parse(exit.fechaHora);
  return (
    Number.isFinite(left) && left >= entered && entered < upper && left > lower
  );
}
function matchesPayment(
  row: BoletaReserva,
  filters: ReservationFilters,
): boolean {
  const method = filters.paymentMethod,
    state = filters.paymentState;
  const selectedMethod =
    method === "ALL" ||
    row.metodoPago === method ||
    row.pagos?.some((p) => p.metodoPago === method);
  if (state === "ALL") return Boolean(selectedMethod);
  if (state === "NO_DISPONIBLE")
    return !Array.isArray(row.pagos) && Boolean(selectedMethod);
  if (state === "SIN_REGISTRO")
    return (
      Array.isArray(row.pagos) &&
      row.pagos.length === 0 &&
      Boolean(selectedMethod)
    );
  return Boolean(
    row.pagos?.some(
      (p) =>
        p.estado === state && (method === "ALL" || p.metodoPago === method),
    ),
  );
}
export function filterReservations(
  rows: readonly BoletaReserva[],
  filters: ReservationFilters,
  now: number,
): BoletaReserva[] {
  if (reservationFiltersError(filters)) return [];
  const lower = filters.from
    ? Date.parse(filters.from + "T00:00:00-04:00")
    : -Infinity;
  const upper = filters.to
    ? Date.parse(filters.to + "T00:00:00-04:00") + 86400000
    : Infinity;
  const dated = Boolean(filters.from || filters.to),
    search = normalizeReservationSearch(filters.search),
    tokens = search.split(" ").filter(Boolean),
    compactSearch = compact(search);
  return rows.filter((row) => {
    if (filters.modality !== "ALL" && row.modalidad !== filters.modality)
      return false;
    if (filters.status !== "ALL" && row.estado !== filters.status) return false;
    if (!matchesPayment(row, filters)) return false;
    const general = normalizeReservationSearch(
      `${row.codigoReserva} ${row.clienteNombre}`,
    );
    const generalMatch =
      !search ||
      tokens.every((token) => general.includes(token)) ||
      (Boolean(compactSearch) &&
        compact(row.codigoReserva).includes(compactSearch));
    if (!dated && generalMatch) return true;
    return row.detalles.some((detail) => {
      if (dated && !matchesUsage(detail, lower, upper, now)) return false;
      const text = normalizeReservationSearch(
        `${general} ${detail.codigoEspacio} ${detail.vehiculoPlaca ?? ""}`,
      );
      return (
        generalMatch ||
        tokens.every((token) => text.includes(token)) ||
        Boolean(
          detail.vehiculoPlaca &&
          compactSearch &&
          compact(detail.vehiculoPlaca).includes(compactSearch),
        ) ||
        (Boolean(compactSearch) &&
          compact(detail.codigoEspacio).includes(compactSearch))
      );
    });
  });
}
