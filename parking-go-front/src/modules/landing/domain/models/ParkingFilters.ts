import type { Parking, ParkingRateMode } from './Parking';

export interface ParkingCoordinates {
  latitude: number;
  longitude: number;
}

export interface ParkingFilters {
  search: string;
  mode: 'all' | ParkingRateMode;
  availableOnly: boolean;
}

export const INITIAL_PARKING_FILTERS: ParkingFilters = { search: '', mode: 'all', availableOnly: false };

export function hasValidCoordinates(point: ParkingCoordinates): boolean {
  return Number.isFinite(point.latitude) && Number.isFinite(point.longitude)
    && Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
}

// Distancia aproximada en linea recta; no representa un recorrido por calles.
export function parkingDistanceKm(from: ParkingCoordinates, to: ParkingCoordinates): number {
  const rad = (degrees: number) => degrees * Math.PI / 180;
  const a = Math.sin(rad(to.latitude - from.latitude) / 2) ** 2
    + Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude))
    * Math.sin(rad(to.longitude - from.longitude) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();

export function filterParkings(parkings: Parking[], filters: ParkingFilters, origin: ParkingCoordinates | null): Parking[] {
  const search = normalize(filters.search);
  const result = parkings.filter(parking =>
    (!search || normalize(`${parking.name} ${parking.address}`).includes(search))
    && (filters.mode === 'all' || parking.rates.some(rate => rate.mode === filters.mode))
    && (!filters.availableOnly || parking.availableSpaces > 0)
  );
  // Sin coordenadas validas no se puede afirmar que un parqueo esta cerca.
  return origin ? result.filter(hasValidCoordinates).sort((a, b) =>
    parkingDistanceKm(origin, a) - parkingDistanceKm(origin, b) || a.id.localeCompare(b.id)
  ) : result;
}
