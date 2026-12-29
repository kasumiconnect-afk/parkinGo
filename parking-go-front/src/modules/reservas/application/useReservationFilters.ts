import { useEffect, useMemo, useState } from "react";
import type { BoletaReserva } from "../../driver/domain/DriverBooking";
import {
  filterReservations,
  hasReservationFilters,
  initialReservationFilters,
  reservationFiltersError,
} from "../domain/ReservationFilters";
import type { ReservationFilterChange } from "../domain/ReservationFilters";
export function useReservationFilters(rows: readonly BoletaReserva[]) {
  const [filters, setFilters] = useState(initialReservationFilters);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = (): void => setNow(Date.now());
    const timer = window.setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const filtered = useMemo(
    () => filterReservations(rows, filters, now),
    [rows, filters, now],
  );
  const change: ReservationFilterChange = (key, value) =>
    setFilters((previous) => ({ ...previous, [key]: value }));
  return {
    filters,
    filtered,
    change,
    clear: () => setFilters(initialReservationFilters()),
    active: hasReservationFilters(filters),
    error: reservationFiltersError(filters),
  };
}
