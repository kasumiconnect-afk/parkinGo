import type { DriverParking } from "./DriverParking";
export type BookingModality = "HORA" | "DIA";

export function reservationRates(parking: DriverParking | null) {
  return (parking?.tarifas ?? []).filter(
    (rate) =>
      (rate.modalidad === "HORA" || rate.modalidad === "DIA") &&
      Number.isFinite(rate.monto) &&
      rate.monto >= 0,
  );
}
