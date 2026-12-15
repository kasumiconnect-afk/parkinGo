import type { ParkingRateMode } from '../../domain/models/Parking';

export const rateLabels: Record<ParkingRateMode, string> = { HORA: 'hora', DIA: 'día', MES: 'mes' };
export const dayLabels: Record<string, string> = {
  LUNES: 'Lunes', MARTES: 'Martes', MIERCOLES: 'Miércoles', JUEVES: 'Jueves',
  VIERNES: 'Viernes', SABADO: 'Sábado', DOMINGO: 'Domingo',
};
export const currency = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 2 });
export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m aprox.` : `${km.toLocaleString('es-BO', { maximumFractionDigits: 1 })} km aprox.`;
}
