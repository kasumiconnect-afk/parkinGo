// src/modules/calificaciones/domain/CalificacionRepository.ts
import type {
  PublicReviewSummary,
  CalificacionModel,
  CrearCalificacionPayload,
  EstacionamientoCalificacionesSummary,
} from './Calificacion';

export interface CalificacionRepository {
  getPublic(parkingId: string): Promise<PublicReviewSummary>;
  crear(payload: CrearCalificacionPayload): Promise<CalificacionModel>;
  getByTenant(): Promise<CalificacionModel[]>;
  getByEstacionamiento(estacionamientoId: string): Promise<EstacionamientoCalificacionesSummary>;
  getMisCalificaciones(): Promise<CalificacionModel[]>;
}
