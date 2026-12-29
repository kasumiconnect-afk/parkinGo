import type { PlazaDisponibilidadDto } from '../dto/disponibilidad.dto.js';

export type DisponibilidadAccess =
  { type: 'owner' | 'operator'; userId: string } | { type: 'superadmin' };
export interface DisponibilidadSnapshot {
  estacionamiento: { id: string; nombre: string };
  plazas: PlazaDisponibilidadDto[];
}
export abstract class DisponibilidadRepository {
  abstract read(
    estacionamientoId: string,
    access: DisponibilidadAccess,
    inicio: Date,
    fin: Date,
  ): Promise<DisponibilidadSnapshot | null>;
}
