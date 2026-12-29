import type { MotivoVencimiento } from '../domain/reserva-vencimiento.policy.js';
import type { EspacioResponseDto } from '../../estacionamientos/dto/espacio-response.dto.js';

export interface ReservaVencidaResult {
  id: string;
  estacionamientoId: string;
  motivo: MotivoVencimiento;
  espacios: EspacioResponseDto[];
}
export abstract class ReservaVencidaRepository {
  abstract findCandidates(now: Date, afterId?: string): Promise<string[]>;
  abstract vencerSiCorresponde(id: string, now: Date): Promise<ReservaVencidaResult | null>;
}
