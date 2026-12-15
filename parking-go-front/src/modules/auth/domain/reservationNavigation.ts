import { getDefaultDashboardRoute, normalizeSystemRole } from './roleRouting';

// La navegacion solo acepta identificadores, nunca URLs de retorno arbitrarias.
export function validParkingId(value: string | null | undefined): string | null {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : null;
}

export function reservationDashboardPath(id: string): string {
  const valid = validParkingId(id);
  return valid ? `/dashboard?reservar=${encodeURIComponent(valid)}` : '/dashboard';
}

export function reservationAuthPath(id: string, mode: 'login' | 'register' = 'login'): string {
  const valid = validParkingId(id);
  return `/auth?mode=${mode}${valid ? `&parkingId=${encodeURIComponent(valid)}` : ''}`;
}

export function postAuthPath(role: string, parkingId: string | null): string {
  const id = validParkingId(parkingId);
  return normalizeSystemRole(role) === 'DRIVER' && id
    ? reservationDashboardPath(id) : getDefaultDashboardRoute(role);
}
