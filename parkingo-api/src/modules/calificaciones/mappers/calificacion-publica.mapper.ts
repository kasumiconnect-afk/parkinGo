import { CalificacionWithRelations } from '../repositories/calificacion.repository.js';
import { CalificacionesPublicasResponseDto } from '../dto/calificaciones-publicas-response.dto.js';

export class CalificacionPublicaMapper {
  static toResponse(records: CalificacionWithRelations[]): CalificacionesPublicasResponseDto {
    return {
      promedio: records.length ? Number((records.reduce((sum, item) => sum + item.puntaje, 0) / records.length).toFixed(1)) : 0,
      total: records.length,
      items: records.map(item => ({ id: item.id, puntaje: item.puntaje, comentario: item.comentario, autor: item.cliente.firstName || 'Conductor', fechaCreado: item.fechaCreado.toISOString() })),
    };
  }
}
